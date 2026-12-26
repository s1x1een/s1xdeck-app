#!/bin/bash
# Builds ../dist/s1xdeck.apk. Needs ANDROID_HOME with platforms;android-35 and build-tools;35.0.1, and a JDK. Fetches ZXing (Apache License 2.0), which reads QR codes.
set -e
cd "$(dirname "$0")"
T=$ANDROID_HOME/build-tools/35.0.1 JAR=$ANDROID_HOME/platforms/android-35/android.jar OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
mkdir -p ../dist
ZX=lib/zxing-core-3.5.3.jar
[ -f $ZX ] || { mkdir -p lib && curl -fsSL https://repo1.maven.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar -o $ZX; }
echo "8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82  $ZX" | sha256sum -c --quiet
"$T/aapt2" compile --dir res -o "$OUT/res.zip"
"$T/aapt2" link "$OUT/res.zip" -I "$JAR" --manifest AndroidManifest.xml --java "$OUT/gen" -o "$OUT/app.apk"
javac -Xlint:-options --release 11 -cp "$JAR:$ZX" -d "$OUT/classes" "$OUT"/gen/de/s1x/deck/R.java src/de/s1x/deck/*.java
# R8 leaves out everything of ZXing that reading a QR code does not need.
# The page only sees methods that still carry their @JavascriptInterface.
echo '-keep class de.s1x.deck.** { *; } -keepattributes RuntimeVisibleAnnotations -dontobfuscate -dontwarn **' > "$OUT/keep.txt"
java -cp "$T/lib/d8.jar" com.android.tools.r8.R8 --release --min-api 26 --lib "$JAR" --pg-conf "$OUT/keep.txt" --output "$OUT" $(find "$OUT/classes" -name '*.class') $ZX
(cd "$OUT" && zip -q app.apk classes.dex)
[ "$("$T/dexdump" -a "$OUT/classes.dex" | grep -c JavascriptInterface)" -ge "$(grep -c "@JavascriptInterface" src/de/s1x/deck/MainActivity.java)" ] || { echo "The page could not talk to the app"; exit 1; }
"$T/zipalign" -f 4 "$OUT/app.apk" "$OUT/aligned.apk"
# Android only installs updates signed with the same key: keep this file, and keep it private.
[ -f s1xdeck.keystore ] || keytool -genkeypair -keystore s1xdeck.keystore -storepass s1xdeck -alias s1xdeck -keyalg RSA -keysize 3072 -validity 20000 -dname CN=s1xdeck
"$T/apksigner" sign --ks s1xdeck.keystore --ks-pass pass:s1xdeck --out ../dist/s1xdeck.apk "$OUT/aligned.apk"
rm -f ../dist/s1xdeck.apk.idsig
