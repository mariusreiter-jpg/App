plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val playVersionCode = System.getenv("PLAY_VERSION_CODE")?.toIntOrNull() ?: 10
val keystorePath = System.getenv("PLAY_KEYSTORE_PATH")
val keystorePassword = System.getenv("PLAY_KEYSTORE_PASSWORD")
val keyAliasEnv = System.getenv("PLAY_KEY_ALIAS")
val keyPasswordEnv = System.getenv("PLAY_KEY_PASSWORD")

android {
    namespace = "de.marius.tracker"
    compileSdk = 36

    defaultConfig {
        applicationId = "de.mariusreiter.eisenbiofeedback.v2"
        minSdk = 26 // Erforderlich für Health Connect SDK & java.time
        targetSdk = 36
        versionCode = playVersionCode
        versionName = "1.0.$playVersionCode"
    }

    signingConfigs {
        if (!keystorePath.isNullOrBlank() &&
            !keystorePassword.isNullOrBlank() &&
            !keyAliasEnv.isNullOrBlank() &&
            !keyPasswordEnv.isNullOrBlank()
        ) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = keystorePassword
                keyAlias = keyAliasEnv
                keyPassword = keyPasswordEnv
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
                ?: signingConfigs.getByName("debug")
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
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")

    // Health Connect direkt (SPEC 3.7 – nur Leserechte, 100 % lokal)
    implementation("androidx.health.connect:connect-client:1.1.0")

    // Coroutines
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
