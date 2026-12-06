#!/bin/bash
# Windows 실행 아이콘(정령섬.exe, 아르낙.exe, 챔피언스.exe, 킵더히어로즈.exe, 반지의제왕.exe, 언락.exe, 요괴디펜스.exe, 별빛순례자.exe)을 빌드한다. 필요: mingw-w64 (apt install gcc-mingw-w64-x86-64)
set -e
cd "$(dirname "$0")"
LIBS="-lws2_32 -lshell32 -lole32 -luuid -ladvapi32"
x86_64-w64-mingw32-windres -c 65001 launcher.rc -O coff -o launcher.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -o "../정령섬.exe" launcher.c launcher.res $LIBS
x86_64-w64-mingw32-windres -c 65001 launcher-arnak.rc -O coff -o launcher-arnak.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -include config-arnak.h -o "../아르낙.exe" launcher.c launcher-arnak.res $LIBS
x86_64-w64-mingw32-windres -c 65001 launcher-champions.rc -O coff -o launcher-champions.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -include config-champions.h -o "../챔피언스.exe" launcher.c launcher-champions.res $LIBS
x86_64-w64-mingw32-windres -c 65001 launcher-keepout.rc -O coff -o launcher-keepout.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -include config-keepout.h -o "../킵더히어로즈.exe" launcher.c launcher-keepout.res $LIBS
x86_64-w64-mingw32-windres -c 65001 launcher-lotr.rc -O coff -o launcher-lotr.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -include config-lotr.h -o "../반지의제왕.exe" launcher.c launcher-lotr.res $LIBS
x86_64-w64-mingw32-windres -c 65001 launcher-unlock.rc -O coff -o launcher-unlock.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -include config-unlock.h -o "../언락.exe" launcher.c launcher-unlock.res $LIBS
x86_64-w64-mingw32-windres -c 65001 launcher-defense.rc -O coff -o launcher-defense.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -include config-defense.h -o "../요괴디펜스.exe" launcher.c launcher-defense.res $LIBS
x86_64-w64-mingw32-windres -c 65001 launcher-pilgrim.rc -O coff -o launcher-pilgrim.res
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -include config-pilgrim.h -o "../별빛순례자.exe" launcher.c launcher-pilgrim.res $LIBS
rm -f launcher.res launcher-arnak.res launcher-champions.res launcher-keepout.res launcher-lotr.res launcher-unlock.res launcher-defense.res launcher-pilgrim.res
echo "빌드 완료: ../정령섬.exe, ../아르낙.exe, ../챔피언스.exe, ../킵더히어로즈.exe, ../반지의제왕.exe, ../언락.exe, ../요괴디펜스.exe, ../별빛순례자.exe"
