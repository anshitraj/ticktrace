// Inserted in place of echo_task in the SDK TinyUSB demo at build time.
#include "hardware/bio.h"
#include "image.h"
#include "hardware/sha.h"
#include "hardware/trng.h"

static char line[2473], out[256];
static unsigned used, pos;
static const char hex[]="0123456789abcdef";

static uint32_t parse(unsigned start, unsigned count) {
    uint32_t v=0;
    while(count--) {
        char c=line[start++];
        v=(v<<4) | (c<='9'? c-'0':c-'a'+10);
    }
    return v;
}
static void put(uint32_t n,unsigned digits) {
    while(digits) out[pos++]=hex[(n>>(4*--digits))&15];
}
static int wait_level(unsigned bank,unsigned target) {
    for(unsigned i=0;i<100000;i++)
        if(bio_fifo_level(bank)==target) return 1;
    return 0;
}
static int experiment(int writing) {
    uint32_t *program=writing?write_code:read_code;
    unsigned length=(writing?sizeof(write_code):sizeof(read_code))/4;
    unsigned groups=0, slots[4];
    for(unsigned i=0;i<4;i++){
        slots[i]=parse(9+i,1);
        if(slots[i]>3) return 1;
        if(!writing){
            uint32_t job=parse(13+i*8,8);
            if((job>>21)!=i+1 || (job&0x1fffff)>0x10ffff) return 1;
        }
        groups |= 1u<<slots[i];
    }
    if(groups&(groups+1)) return 1;
    if(bio_init(FCLK_HZ)) return 2;
    for(unsigned i=0;i<4;i++){
        program[0]=(program[0]&0xffffffu)|(1u<<(28+slots[i]));
        if(bio_load_code_words(i,program,length)) return 3;
    }
    BIO_SFR_QDIV0=BIO_SFR_QDIV1=BIO_SFR_QDIV2=BIO_SFR_QDIV3=1u<<16;
    BIO_SFR_ELEVEL=0x10540000;
    BIO_SFR_ETYPE=0xf00000;
    bio_start_cores(15);
    if(!wait_level(2,4)) return 4;
    delay_us(2);
    put(BIO_SFR_FLEVEL,4);
    if(BIO_SFR_FLEVEL!=0x400) return 5;
    if(!writing){
        for(unsigned i=0;i<4;i++) bio_push_fifo0(parse(13+i*8,8));
        if(!wait_level(0,4)) return 6;
        put(BIO_SFR_FLEVEL,4);
    }
    unsigned expected=0;
    for(unsigned step=0;groups;step++,groups>>=1){
        for(unsigned i=0;i<4;i++) expected+=slots[i]==step;
        if(step<2) bio_push_fifo2(1); else bio_push_fifo3(1);
        if(!wait_level(writing?0:1,expected)) return 7;
        delay_us(2);
        put(BIO_SFR_FLEVEL,4);
    }
    unsigned left=bio_fifo_level(0), reports=bio_fifo_level(1);
    if(left>4 || reports>4 || (writing?left:reports)!=4) return 8;
    for(unsigned i=0;i<reports;i++){
        if(!bio_fifo_level(1)) return 9;
        put(bio_pop_fifo1(),8);
    }
    for(unsigned i=0;i<left;i++){
        if(!bio_fifo_level(0)) return 10;
        put(bio_pop_fifo0(),8);
    }
    return 0;
}
// D + nonce + initial F1 depth + four instruction offsets (f parks a core).
// Never load host-supplied machine code. Only move the single F1 write.
static int probe(void) {
    unsigned depth=parse(9,1), active=0;
    if(depth>4) return 1;
    for(unsigned i=0;i<4;i++){
        unsigned offset=parse(10+i,1);
        if(offset!=15 && offset>3) return 1;
        active+=offset!=15;
    }
    if(!active || active+depth>BIO_FIFO_DEPTH) return 1;
    if(bio_init(FCLK_HZ)) return 2;
    uint32_t image[16];
    for(unsigned i=0;i<4;i++){
        unsigned offset=parse(10+i,1);
        for(unsigned k=0;k<16;k++) image[k]=probe_code[k];
        image[7]=probe_code[8];
        if(offset==15) image[7]=probe_code[15];
        else image[7+offset]=probe_code[7];
        if(bio_load_code_words(i,image,16)) return 3;
    }
    BIO_SFR_QDIV0=BIO_SFR_QDIV1=BIO_SFR_QDIV2=BIO_SFR_QDIV3=1u<<16;
    BIO_SFR_ELEVEL=0x10540000;
    BIO_SFR_ETYPE=0xf00000;
    bio_start_cores(15);
    if(!wait_level(2,4)) return 4;
    delay_us(2);
    if(BIO_SFR_FLEVEL!=0x400) return 5;
    for(unsigned i=0;i<depth;i++) bio_push_fifo1(0x80+i);
    if(!wait_level(1,depth)) return 6;
    put(BIO_SFR_FLEVEL,4);
    bio_push_fifo2(1);
    if(!wait_level(0,active)) return 7;
    delay_us(2);
    put(BIO_SFR_FLEVEL,4);
    unsigned count=bio_fifo_level(1);
    if(count>BIO_FIFO_DEPTH || bio_fifo_level(0)!=active) return 8;
    for(unsigned i=0;i<count;i++){
        if(!bio_fifo_level(1)) return 9;
        put(bio_pop_fifo1(),8);
    }
    for(unsigned i=0;i<active;i++){
        if(!bio_fifo_level(0)) return 10;
        put(bio_pop_fifo0(),8);
    }
    return 0;
}
// B = board-selected shuffle, S = supplied seed. E finishes either one.
// Hash the actual opening and R/W/D replies including their LF delimiters.
static sha256_ctx_t stream;
static uint32_t session;
static unsigned limit, received;
static uint32_t last_random[4];
static int have_random;

static int hash_self_test(void) {
    static const uint8_t known[32]={
        0xba,0x78,0x16,0xbf,0x8f,0x01,0xcf,0xea,
        0x41,0x41,0x40,0xde,0x5d,0xae,0x22,0x23,
        0xb0,0x03,0x61,0xa3,0x96,0x17,0x7a,0x9c,
        0xb4,0x10,0xff,0x61,0xf2,0x00,0x15,0xad};
    uint8_t result[32];
    if(sha256_stream_init(&stream) ||
       sha256_stream_update(&stream,(const uint8_t *)"abc",3) ||
       sha256_stream_final(&stream,result)) return 0;
    for(unsigned i=0;i<32;i++) if(result[i]!=known[i]) return 0;
    return 1;
}
static int start_report(void) {
    uint32_t rng[4];
    limit=0;
    received=0;
    session=parse(1,8);
    unsigned total=parse(9,4);
    if(total<1 || total>9000) return 0x11;
    trng_init();
    if(trng_generate(rng,4)) return 0x12;
    int constant=1, repeated=have_random;
    for(unsigned i=0;i<4;i++){
        if(rng[i]!=rng[0]) constant=0;
        if(rng[i]!=last_random[i]) repeated=0;
    }
    if(constant || repeated) return 0x13;
    for(unsigned i=0;i<4;i++) last_random[i]=rng[i];
    have_random=1;
    if(!hash_self_test() || sha256_stream_init(&stream)) return 0x14;
    for(unsigned i=0;i<4;i++) put(rng[i],8);
    limit=total;
    return 0;
}
static int finish_report(void) {
    uint8_t digest[32];
    if(!limit || session!=parse(1,8)) return 0x15;
    limit=0;
    if(sha256_stream_final(&stream,digest)) return 0x16;
    put(received,4);
    for(unsigned i=0;i<32;i++) put(digest[i],2);
    return 0;
}
#include "apps.inc"
static void handle(void){
    int writing=(used==13 && line[0]=='W');
    int probing=(used==14 && line[0]=='D');
    int begin=(used==13 && line[0]=='B') || (used==21 && line[0]=='S');
    int end=used==9 && line[0]=='E';
    int app=(line[0]=='P' && used>=30 && used<=126) || (line[0]=='M' && used>=9);
    if(!(app || begin || end || writing || probing || (used==9 && line[0]=='H') || (used==45 && line[0]=='R'))) return;
    for(unsigned i=1;i<used;i++)
        if(!((line[i]>='0'&&line[i]<='9')||(line[i]>='a'&&line[i]<='f'))) return;
    if(app) {
        limit=0;
        app_request();
        return;
    }
    pos=0;
    out[pos++]=(begin||end)?'2':'1';
    for(unsigned i=0;i<used;i++) out[pos++]=line[i];
    if(!begin && !end) for(unsigned i=0;i<64;i++) out[pos++]=probing?PROBE_HASH[i]:writing?WRITE_HASH[i]:READ_HASH[i];
    unsigned status=pos;
    pos+=2;
    int error=0;
    int sample=writing || probing || line[0]=='R';
    if(begin) error=start_report();
    if(end) error=finish_report();
    if(sample){
        error=probing?probe():experiment(writing);
        if(error) put(BIO_SFR_FLEVEL,4);
        bio_stop_cores(15);
        BIO_SFR_FIFO_CLR=15;
        BIO_SFR_ETYPE=0;
    }
    out[status]=hex[error>>4];
    out[status+1]=hex[error&15];
    out[pos++]='\n';
    if(limit && (begin || sample)){
        if(error || (sample && received>=limit) ||
           sha256_stream_update(&stream,(const uint8_t *)out,pos)){
            limit=0;
            if(!error){out[status]='1';out[status+1]='7';}
        }else if(sample) received++;
    }
    tud_cdc_write(out,pos);
    tud_cdc_write_flush();
}
static void echo_task(void){
    if(!tud_cdc_connected()){ used=0; limit=0; return; }
    if(!tud_cdc_available() || tud_cdc_write_available()<sizeof(out)) return;
    int ch=tud_cdc_read_char();
    if(ch=='\n'){if(used && used<=sizeof(line)) handle(); used=0;}
    else if(used<sizeof(line)) line[used++]=ch;
    else used=sizeof(line)+1;
}
