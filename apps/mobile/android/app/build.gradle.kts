import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Firma propia de publicación: android/key.properties (ignorado por Git). El almacén de claves vive
// fuera del repositorio. Ver README, «Firma de la APK».
val firma = Properties().apply {
    val archivo = rootProject.file("key.properties")
    if (archivo.exists()) archivo.inputStream().use { load(it) }
}
val conFirmaPropia = !firma.isEmpty

android {
    namespace = "pe.edu.unsch.ayni_safe"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "pe.edu.unsch.ayni_safe"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName

        // Host público de la API para los App Links (enlaces del correo). Se define en
        // android/local.properties (ignorado por Git) como `ayni.api.host=api.ejemplo.pe`, o con
        // -Payni.api.host=... Sin definirlo queda un host reservado que no coincide con ningún enlace.
        val local = Properties().apply {
            val archivo = rootProject.file("local.properties")
            if (archivo.exists()) archivo.inputStream().use { load(it) }
        }
        manifestPlaceholders["apiHost"] =
            (project.findProperty("ayni.api.host") as String?)
                ?: local.getProperty("ayni.api.host")
                ?: "api.ayinisafe.invalid"
    }

    signingConfigs {
        if (conFirmaPropia) {
            create("release") {
                fun dato(nombre: String) =
                    firma.getProperty(nombre) ?: error("Falta `$nombre` en android/key.properties")
                storeFile = file(dato("storeFile"))
                storePassword = dato("storePassword")
                keyAlias = dato("keyAlias")
                keyPassword = dato("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // Sin key.properties se firma con la clave de depuración para que `flutter run --release`
            // siga funcionando; esa APK no se publica.
            if (!conFirmaPropia) logger.warn("AVISO: sin android/key.properties; release firmado con la clave de depuración.")
            signingConfig = signingConfigs.getByName(if (conFirmaPropia) "release" else "debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
