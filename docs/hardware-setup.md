# Physical Dabao · experimental

## Chip apps firmware · 16 December 2026

The development A0 now runs the 167-block application. SHA-256 of the installed UF2 is `5aea97923d43ea2997bbb22f2d98d8fa539b6d4a956022829be6b8d284fd0ab3`. The SDK validated the application addresses from 0x60060000 through 0x6006a6ff. Both boot partition hashes matched before and after installation. Bootwait stayed enabled with no counter change. Boot1 returned after reset, then the application appeared on COM14.

The P and M commands require this version. Older commands were retested, including the 3,120-case discovery sweep and 1,125 earlier trials. The [new programs](chip-apps.md) include 1,024 timing checks on USB. An intermediate SDK signature experiment stopped responding and required a physical reset. The installed build uses Monocypher on the CPU for verification. The build pulls its pinned 4.0.2 sources into .local and includes them in the temporary SDK build. Keep the [upstream notices](https://github.com/LoupVaillant/Monocypher/blob/0d85f98c9d9b0227e42cf795cb527dff372b40a4/LICENCE.md) with any redistribution.

## Earlier Discover firmware · 16 December 2026

The timing sweep needs the **D** command. The 139-block application was previously installed on this development A0. Its UF2 SHA-256 is `c31bc0ec7f2ce7bb18965b3bd19b10a8c8ee0066fd3b137cc1a494646e9edda6`. All blocks were within the application range, from 0x60060000 through 0x60068aff. The SDK confirmed unchanged boot0 and boot1 hashes, existing bootwait enabled, no bootwait counter change and boot1 returning after reset. Two 3,120-case USB sweeps on COM14 matched the Verilator matrix. The earlier read, write and hardware report commands also passed a fresh 1,125-case run.

Older SameTick installations still work for the earlier experiments. They cannot run Discover over USB. If you have an older build, use the offline explorer or recorded data. A successful H handshake identifies the reader template only. A D reply also has to identify the probe template. [Protocol and reproduction](discovery.md).

**Verified on Dabao A0.** Boot1 answered on COM13. Dabao Processor Lab enumerated on COM14 and completed both 75-schedule sweeps via pyserial. Chrome Web Serial independently ran all 75 BOAT schedules on COM14. Port numbers may differ on your computer. A USB data cable suffices for this design. No external UART is used.

In Chrome, choose **Connect Dabao** and select **Dabao USB Serial - Dabao CDC**. Look for **Dabao ready · USB**. Keep PASS or type four letters and click **Run live test**. Click **Separate the readers** to repeat the experiment with the readers taking turns. For the editable experiment choose **All tools** and check for **Physical Dabao** and **Dabao connected**. Run **BOAT → BOBA** to reproduce the duplicate, then **Read one at a time** to serialize the reads. Both should pass **Silicon vs RTL**. Only the second should pass **Exactly once**. To verify the saved [Chrome sweep](chrome-sweep.json) offline, run `node tools/verify-sweep.mjs docs/chrome-sweep.json public/rtl.json` from the project root.

## Earlier hardware report firmware

An earlier application on the same development board was acknowledged in 136 blocks. The UF2 file SHA-256 was `4a0972ac86143a96576fc7b1317245e09b23e34a34b5c8794d4b9a1a60776f89`. The SDK checked that the boot partition hashes were unchanged. Bootwait remained enabled. The application reappeared on COM14. Chrome completed the guided reads, writes and a fresh 1,125-trial hardware report on that port.

The build uses the pinned SDK’s TRNG and streaming SHA-256 drivers. The build script patches the temporary TRNG source to return an error if the second wait expires without enough words in the buffer. It leaves the SDK checkout untouched. Read the [protocol and limits](verification.md) before interpreting the checksum.

## Earlier reader and writer firmware

On 15 December 2026 the previously provisioned development board received the combined reader and writer application. The SDK acknowledged 117 blocks, confirmed unchanged boot partition hashes and left the already enabled bootwait setting untouched. The SHA-256 of the installed UF2 file was `a1276cb721c9f1a9f72faa3098a10f3477e4af2a09516a86378f75547427aef5`. Build metadata may change the digest of a later build. This earlier version can run R and W commands but has no hardware report support.

The older reader-only image still answers H and R. It cannot answer W. Use the updated build for Writers or Stress lab. A writer timeout is a failed acquisition. The current program does not accept a remote reset command. On this board, tapping RESET or disconnecting and reconnecting power returned it to boot1.

Chrome and the command-line tool independently acquired 1,125 trials each. [Verification](verification.md) explains both report formats. To run the combined bench from the CLI, use the instructions at the [top of the README](../README.md).

## Check before doing anything irreversible

1. Connect the board directly using a USB data cable. In Windows PowerShell run `Get-PnpDevice -PresentOnly -Class Ports | Select-Object FriendlyName,InstanceId`. Compare with the unplugged list. Ignore Bluetooth ports. A serial port alone does not identify the firmware.
2. The chooser also accepts boot1 (1D50:6196). A read-only bootwait check identifies bootloader mode. Disconnect to release the port before other tools use it. If Dabao Processor Lab firmware is already running, close other serial clients. Open the app in Chrome or Edge at http://127.0.0.1:5173 and choose **Connect Dabao**. The SDK’s test VID/PID 1209:0001 is shared. Choose only the newly attached CDC port. The UI requires a nonce echo, protocol version and expected BIO template hash before showing connected. A stock console or BIO-loader cannot answer this request.
3. Otherwise stop here unless the owner has accepted the consequences below. The reference model and saved RTL need no USB permissions.

**First developer boot can permanently erase factory secrets, invalidate credentials and advance a one-way counter.** The flasher overwrites the application and can advance the bootwait counter even without persistent mode. See [BOOTCHAIN.md](https://github.com/betrusted-io/xous-core/blob/dev/bao1x-boot/BOOTCHAIN.md) and [serial_flash.py](https://github.com/ArmstrongSubero/dabao-sdk/blob/26003ea0e64d36519e5860c553e99b2324ab9922/tools/serial_flash.py). Do not use a credential-bearing board for this experiment. Never infer development status from the COM number.

## Build only

Inside Ubuntu WSL, from the repository root, after installing the RTL prerequisites in the README:

```sh
sudo apt-get install gcc-riscv64-unknown-elf libnewlib-dev python3-venv
git clone https://github.com/ArmstrongSubero/dabao-sdk .local/sdk
git -C .local/sdk checkout --detach 26003ea0e64d36519e5860c553e99b2324ab9922
python3 -m venv .local/venv --copies
source .local/venv/bin/activate
python -m pip install pure25519==0.0.1
C_INCLUDE_PATH=/usr/include/newlib bash tools/board.sh
```

The script exports the pinned SDK into a temporary directory, substitutes the Dabao Processor Lab CDC handler for the echo task, selects the installed cross compiler and runs the SDK build and signing tools. It never opens a port. Output is `.local/sametick.uf2`. Tested with Ubuntu GCC 14.2.0 and Python 3.14. The USB descriptors are the SDK bench demo's. The UF2 is a development artifact, excluded from source control.

## Owner-only deployment

Use a dedicated board with explicit owner authorization for the permanent developer transition and application replacement. Check bootwait first. Use the SDK's documented boot1 REPL route. Press RESET. If persistent boot is active, hold PROG, press and release RESET, wait one second, then release PROG. Check the boot1 port again. With Windows Python 3 and pyserial installed, the SDK command is `py -3 .local/sdk/tools/serial_flash.py COMn .local/sametick.uf2` where COMn is the confirmed boot1 port. Do not guess the port or use persistent mode. The initial reader-only installation called the SDK flash_uf2 routine with a guard against any bootwait change. All 116 blocks were acknowledged, boot0 and boot1 hashes were unchanged, and bootwait was already enabled. Stop on an unexpected prompt, audit failure or unknown device state.

Once the application enumerates, reconnect as above. Start with one BOAT run. Inspect four distinct core tags, readiness, levels, remaining words and raw payload. Compare to the bundled RTL, then repeat and try one-at-a-time before a sweep. On timeout retain the error in Evidence, disconnect, check enumeration and reconnect. A matching output cannot establish a physical clock edge. No waveform is sampled on the board.


## Restart and collect

Bootwait remains enabled. A RESET can bring back the BAOCHIP drive and COM13. On this board with Dabao Processor Lab installed, select that port, choose **Start installed app**, confirm, and wait for the application port. Connect again to the new port. Boot sends one command without rewriting the image or changing bootwait. Do not start an unknown developer image.

To collect hardware JSON from PowerShell instead of Chrome, disconnect the browser first. With pyserial 3.5 installed and the application running, use a fresh output filename.

```powershell
py -3 tools/usb_sweep.py COM14 BOAT .local/boat-capture.json
node tools/verify-sweep.mjs .local/boat-capture.json public/rtl.json
```

Capture uses the validated CDC handshake, independent random request IDs, a four-second read timeout and the actual packed responses. The script refuses to replace an existing capture. The reference predictions and RTL comparison run separately.
