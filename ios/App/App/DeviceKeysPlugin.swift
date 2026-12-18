import Capacitor
import Security

/// O segredo da conta no Keychain. `ThisDeviceOnly`: não vai pro iCloud nem abre em outro aparelho restaurado de backup.
/// O Keychain sobrevive a apagar o app: quem instala de novo no mesmo iPhone não precisa do código.
@objc(DeviceKeysPlugin)
final class DeviceKeysPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "DeviceKeysPlugin"
    let jsName = "DeviceKeys"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]

    private func item(_ name: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "com.moodometro.app.chaves", kSecAttrAccount: name]
    }

    @objc func get(_ call: CAPPluginCall) {
        guard let name = call.getString("name") else { return call.reject("Falta o nome") }
        var found: CFTypeRef?
        let query = item(name).merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 }
        switch SecItemCopyMatching(query as CFDictionary, &found) {
        case errSecSuccess:
            guard let data = found as? Data, let value = String(data: data, encoding: .utf8) else { return call.reject("Chave ilegível") }
            call.resolve(["value": value])
        case errSecItemNotFound:
            call.resolve(["value": NSNull()])
        case let status:
            fail(call, status)
        }
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let value = call.getString("value") else { return call.reject("Falta o nome ou o valor") }
        let content: [CFString: Any] = [
            kSecValueData: Data(value.utf8),
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(item(name) as CFDictionary, content as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(item(name).merging(content) { $1 } as CFDictionary, nil)
        }
        status == errSecSuccess ? call.resolve() : fail(call, status)
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let name = call.getString("name") else { return call.reject("Falta o nome") }
        let status = SecItemDelete(item(name) as CFDictionary)
        status == errSecSuccess || status == errSecItemNotFound ? call.resolve() : fail(call, status)
    }

    private func fail(_ call: CAPPluginCall, _ status: OSStatus) {
        call.reject("Keychain respondeu \(status)", String(status))
    }
}
