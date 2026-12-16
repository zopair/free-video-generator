#!/usr/bin/env python3
"""Adds a release signing config to the generated android/app/build.gradle (idempotent)."""
import pathlib, sys

path = pathlib.Path(__file__).resolve().parent / "android/app/build.gradle"
src = path.read_text()

if "signingConfigs" in src:
    print("signing config already present")
    sys.exit(0)

header = """def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

def ksPath = System.getenv("SIGNING_KEY_PATH") ?: keystoreProperties['storeFile']
def ksPass = System.getenv("SIGNING_STORE_PASSWORD") ?: keystoreProperties['storePassword']
def ksAlias = System.getenv("SIGNING_KEY_ALIAS") ?: keystoreProperties['keyAlias']
def ksKeyPass = System.getenv("SIGNING_KEY_PASSWORD") ?: keystoreProperties['keyPassword']
def hasSigning = ksPath != null && ksPass != null && ksAlias != null && ksKeyPass != null

"""
src = header + src

build_types = """    signingConfigs {
        release {
            if (hasSigning) {
                storeFile file(ksPath)
                storePassword ksPass
                keyAlias ksAlias
                keyPassword ksKeyPass
                enableV1Signing true
                enableV2Signing true
                enableV3Signing true
            }
        }
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
            if (hasSigning) {
                signingConfig signingConfigs.release
            }
        }
    }"""

old = """    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }"""
if old not in src:
    raise SystemExit("buildTypes block not found — Capacitor template changed")
src = src.replace(old, build_types)
import re as _re
src = _re.sub(r"versionCode\s+\d+", "versionCode 4", src, count=1)
src = _re.sub(r'versionName\s+"[^"]*"', 'versionName "1.3.0"', src, count=1)
path.write_text(src)
print("signing config added (v1+v2+v3), version bumped to 4 / 1.3.0")
