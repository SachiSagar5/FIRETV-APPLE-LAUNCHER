plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.sachi.tvlauncher"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.sachi.tvlauncher"
        minSdk = 22
        targetSdk = 34
        versionCode = 4
        versionName = "2.1"
    }

    // Bundled hero preview clips must stay uncompressed so MediaPlayer
    // can play them directly from assets via AssetFileDescriptor.
    androidResources {
        noCompress += listOf("mp4")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(kotlin("stdlib"))
}
