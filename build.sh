#!/bin/bash
# Buduje KronikiMocy.apk. Ubuntu: apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java openjdk-21-jdk
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf build; mkdir -p build/classes
[ -f klucz.jks ] || keytool -genkeypair -keystore klucz.jks -storepass kronikimocy -alias gra -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Kroniki Mocy"
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d build/classes $(find java -name '*.java')
dalvik-exchange --dex --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A assets -I "$JAR" -F build/raw.apk
(cd build && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 build/raw.apk build/aligned.apk
apksigner sign --ks klucz.jks --ks-pass pass:kronikimocy --out KronikiMocy.apk build/aligned.apk
rm -f KronikiMocy.apk.idsig; ls -la KronikiMocy.apk
