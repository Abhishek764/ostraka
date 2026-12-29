import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Holds the release signing key. Git ignores it; without it the release build is unsigned.
val keystore = Properties().apply {
    rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use(::load)
}

/** A setting that `-Postraka.<name>=…` can replace, to test against a local chain. */
fun setting(name: String, default: String) = providers.gradleProperty("ostraka.$name").getOrElse(default)

android {
    namespace = "io.github.abhishek764.ostraka"
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }

    defaultConfig {
        applicationId = "io.github.abhishek764.ostraka"
        minSdk = 28
        targetSdk = 36
        versionCode = 2
        versionName = "0.1.1"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "CONTRACT", "\"${setting("contract", "0x72241659c06f13469422417e567a6A498a38b06b")}\"")
        buildConfigField("String", "RPC_URL", "\"${setting("rpcUrl", "https://sepolia.base.org")}\"")
        buildConfigField("long", "CHAIN_ID", "${setting("chainId", "84532")}L")
        buildConfigField("String", "CHAIN_NAME", "\"${setting("chainName", "Base Sepolia")}\"")
    }

    signingConfigs {
        if (!keystore.isEmpty) create("release") {
            storeFile = file(keystore.getProperty("storeFile"))
            storePassword = keystore.getProperty("storePassword")
            keyAlias = keystore.getProperty("keyAlias")
            keyPassword = keystore.getProperty("keyPassword")
        }
    }

    buildTypes {
        release { signingConfig = signingConfigs.findByName("release") }
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets.getByName("test").resources.directories.add("../../tests/fixtures")

    packaging.resources.excludes += setOf(
        "META-INF/{AL2.0,LGPL2.1}", "META-INF/DISCLAIMER", "META-INF/versions/9/OSGI-INF/MANIFEST.MF",
    )
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    implementation("org.web3j:crypto:5.0.0")

    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(platform("androidx.compose:compose-bom:2026.12.00"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    // Android's own copy is an empty stub in unit tests.
    testImplementation("org.json:json:20250517")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.11.0")
}
