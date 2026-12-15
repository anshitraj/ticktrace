// Included by the CDC application. No jumps, memory, CSR or I/O in user code.
// Only the fixed wrapper can reach event/FIFO registers.
#include "monocypher-ed25519.h"

static int source_allowed(unsigned r) {
    return r==0 || r==1 || (r>=4 && r<=9);
}
static int allowed(uint32_t word) {
    unsigned op=word&127, rd=(word>>7)&31, fn=(word>>12)&7;
    unsigned a=(word>>15)&31, b=(word>>20)&31, top=word>>25;
    if(rd<4 || rd>9 || !source_allowed(a)) return 0;
    if(op==0x33) return source_allowed(b) && (top==0 || (top==32 && (fn==0 || fn==5)));
    if(op!=0x13 || b==20) return 0;
    if(fn==1) return top==0;
    if(fn==5) return top==0 || top==32;
    return 1;
}
static int run_kernel(void) {
    unsigned mode=parse(9,1), n=(used-30)/8;
    if(mode>2 || n==0 || n>12 || used!=30+8*n) return 0x20;
    for(unsigned i=0;i<4;i++) if(parse(10+i,1)>3) return 0x20;
    for(unsigned i=0;i<n;i++) if(!allowed(parse(30+8*i,8))) return 0x21;
    if(bio_init(FCLK_HZ)) return 2;
    bio_event_clear(0xffffff);
    delay_us(2);
    if(mode==2) bio_event_set(0xffffff);
    delay_us(2);
    if((bio_event_status()&0xffffff)!=(mode==2?0xffffff:0)) return 0x22;
    for(unsigned i=0;i<4;i++) {
        uint32_t image[40];
        for(unsigned k=0;k<40;k++) image[k]=kernel_code[k];
        for(unsigned j=0;j<4;j++) image[2+2*j]|=parse(14+4*i+j,1)<<20;
        for(unsigned j=0;j<n;j++) image[14+j]=parse(30+8*j,8);
        image[31]=0x13;
        unsigned dest=mode==0?17:27+mode;
        image[31+parse(10+i,1)]=0x20013u|(dest<<7);
        if(bio_load_code_words(i,image,40)) return 3;
    }
    BIO_SFR_QDIV0=BIO_SFR_QDIV1=BIO_SFR_QDIV2=BIO_SFR_QDIV3=1u<<16;
    BIO_SFR_ELEVEL=0x10540000;
    BIO_SFR_ETYPE=0xf00000;
    bio_start_cores(15);
    if(!wait_level(2,4)) return 4;
    delay_us(2);
    if(BIO_SFR_FLEVEL!=0x400) return 5;
    bio_push_fifo2(1);
    if(!wait_level(0,4)) return 7;
    delay_us(2);
    unsigned count=bio_fifo_level(1);
    if(count>4 || bio_fifo_level(0)!=4) return 8;
    put(BIO_SFR_FLEVEL,4);
    put(bio_event_status()&0xffffff,6);
    for(unsigned i=0;i<count;i++) {
        if(!bio_fifo_level(1)) return 9;
        put(bio_pop_fifo1(),8);
    }
    for(unsigned i=0;i<4;i++) {
        if(!bio_fifo_level(0)) return 10;
        put(bio_pop_fifo0(),8);
    }
    return 0;
}

// Verify a single public signature over the original serialized legacy message.
// Packet = 01 | signature (64) | message, first account key at message + 4.
// This command never signs, stores keys or interacts with a network.
static int verify_packet(void) {
    static uint8_t bytes[1232];
    unsigned size=(used-9)/2;
    if(size<134 || size>sizeof(bytes) || used!=9+2*size) return 0x30;
    for(unsigned j=0;j<size;j++) bytes[j]=parse(9+j*2,2);
    uint8_t *message=bytes+65;
    if(bytes[0]!=1 || message[0]!=1 || message[3]<1 || message[3]>35 ||
       size<102+32u*message[3]) return 0x30;
    int rc=crypto_ed25519_check(bytes+1,message+4,message,size-65);
    put(rc==0,2);
    return 0;
}
static void app_request(void) {
    static sha256_ctx_t digest;
    uint8_t hash[32];
    pos=0;
    out[pos++]='3';
    for(unsigned i=0;i<9;i++) out[pos++]=line[i];
    if(sha256_stream_init(&digest) ||
       sha256_stream_update(&digest,(const uint8_t *)line,used) ||
       sha256_stream_final(&digest,hash)) return;
    for(unsigned j=0;j<32;j++) put(hash[j],2);
    unsigned status=pos;
    pos+=2;
    int error;
    if(line[0]=='P') {
        for(unsigned i=0;i<64;i++) out[pos++]=KERNEL_HASH[i];
        error=run_kernel();
        if(error!=0x20 && error!=0x21) {
            bio_stop_cores(15);
            BIO_SFR_ETYPE=0;
            BIO_SFR_FIFO_CLR=15;
            bio_event_clear(0xffffff);
        }
    } else error=verify_packet();
    out[status]=hex[error>>4];
    out[status+1]=hex[error&15];
    out[pos++]='\n';
    tud_cdc_write(out,pos);
    tud_cdc_write_flush();
}
