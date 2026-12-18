import AppIntents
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

/// Pequeno: só o humor do par, ou de quem a pessoa escolheu.
struct WidgetHumor: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "WidgetHumor", intent: EscolherPessoa.self, provider: EscolhaProvider()) { entry in
            HumorView(now: entry).tapOpens()
        }
        .configurationDisplayName("Humor do par")
        .description("Como o seu par está, na tela inicial. Toque e segure pra escolher outra pessoa.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

/// Médio: o humor do par e o último recado do mural.
struct WidgetRecado: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "WidgetRecado", intent: EscolherPessoa.self, provider: EscolhaProvider()) { entry in
            RecadoView(now: entry).tapOpens()
        }
        .configurationDisplayName("Humor e recado")
        .description("O humor e o último recado do mural do seu par, ou de quem você escolher.")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

/// Quadrado: o último desenho que o par mandou.
struct WidgetDesenho: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "WidgetDesenho", intent: EscolherPessoa.self, provider: EscolhaProvider()) { entry in
            // Sem desenho pra mostrar, o toque já abre o papel em branco.
            DesenhoView(now: entry).tapOpens(entry.data.estado == "ok" && entry.data.desenho == nil ? "desenho" : "janela")
        }
        .configurationDisplayName("Último desenho")
        .description("O último desenho que o seu par te mandou, ou quem você escolher.")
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

// MARK: Escolher de quem é o widget

/// Uma conexão confirmada pelos dois, como o app deixou no arquivo (só o primeiro nome).
struct Pessoa: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Pessoa"
    static let defaultQuery = PessoaQuery()

    var id: String
    var nome: String
    var tipo: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(nome)", subtitle: tipo == "namoro" ? "Namoro" : tipo == "amizade" ? "Amizade" : "")
    }
}

struct PessoaQuery: EntityQuery {
    private func all() -> [Pessoa] {
        (WidgetStore.read().lista ?? []).map { Pessoa(id: $0.chave, nome: $0.nome, tipo: $0.tipo) }
    }

    /// Conexão que saiu do arquivo continua escolhida: assim o widget pede outra, em vez de voltar sozinho pro namoro.
    func entities(for identifiers: [String]) async throws -> [Pessoa] {
        let list = all()
        return identifiers.map { id in list.first { $0.id == id } ?? Pessoa(id: id, nome: "Conexão desfeita", tipo: "") }
    }

    func suggestedEntities() async throws -> [Pessoa] { all() }
}

struct EscolherPessoa: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Escolher pessoa"
    static let description = IntentDescription("De quem este widget mostra o humor, o recado e o desenho. Vazio: o seu namoro.")

    @Parameter(title: "Pessoa")
    var pessoa: Pessoa?
}

struct EscolhaProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> Moment { .example }

    func snapshot(for configuration: EscolherPessoa, in context: Context) async -> Moment {
        context.isPreview ? .example : Moment(date: .now, data: WidgetStore.read().para(configuration.pessoa?.id))
    }

    func timeline(for configuration: EscolherPessoa, in context: Context) async -> Timeline<Moment> {
        await Novidade.check()
        return Provider.timeline(WidgetStore.read().para(configuration.pessoa?.id))
    }
}
