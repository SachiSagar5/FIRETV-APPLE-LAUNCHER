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
        versionCode = 5
        versionName = "2.2.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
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

    androidResources {
        noCompress += listOf("jpg", "jpeg", "png", "webp", "woff2", "mp4")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
}
