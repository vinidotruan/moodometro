import SwiftUI
import WidgetKit

@main
struct MoodWidgets: WidgetBundle {
    var body: some Widget {
        WidgetHumor()
        WidgetRecado()
        WidgetDesenho()
        WidgetBloqueio()
    }
}

/// Pequeno: só o humor do par.
struct WidgetHumor: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WidgetHumor", provider: Provider()) { entry in
            HumorView(now: entry).tapOpens()
        }
        .configurationDisplayName("Humor do par")
        .description("Como o seu par está, na tela inicial.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

/// Médio: o humor do par e o último recado do mural.
struct WidgetRecado: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WidgetRecado", provider: Provider()) { entry in
            RecadoView(now: entry).tapOpens()
        }
        .configurationDisplayName("Humor e recado")
        .description("O humor do seu par e o último recado do mural.")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

/// Quadrado: o último desenho que o par mandou.
struct WidgetDesenho: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WidgetDesenho", provider: Provider()) { entry in
            // Sem desenho pra mostrar, o toque já abre o papel em branco.
            DesenhoView(now: entry).tapOpens(entry.data.estado == "ok" && entry.data.desenho == nil ? "desenho" : "janela")
        }
        .configurationDisplayName("Último desenho")
        .description("O último desenho que o seu par te mandou.")
        .supportedFamilies([.systemSmall, .systemLarge])
        .contentMarginsDisabled()
    }
}

private extension View {
    func tapOpens(_ page: String = "janela") -> some View {
        widgetURL(URL(string: "com.moodometro.app://\(page)"))
            // Letra grande do sistema vale aqui também, até onde o espaço aguenta.
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
}
