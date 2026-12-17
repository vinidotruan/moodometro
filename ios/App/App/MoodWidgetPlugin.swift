import Capacitor
import WidgetKit

/// O app entrega o retrato pronto (src/app/core/widget.service.ts); aqui só guarda e redesenha os widgets.
@objc(MoodWidgetPlugin)
final class MoodWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MoodWidgetPlugin"
    let jsName = "MoodWidget"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
    ]

    @objc func save(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { return call.reject("Sem conteúdo") }
        do {
            try WidgetStore.save(json)
            WidgetCenter.shared.reloadAllTimelines()
            call.resolve()
        } catch {
            call.reject("Não deu pra guardar")
        }
    }
}
