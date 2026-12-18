import SwiftUI
import WidgetKit

/// Cores que o app gravou junto do retrato. Antes da primeira vez valem as do tema Lavanda.
struct Look {
    let back, side, line, text, soft, mood, onMood: Color

    init(_ cores: [String: String]?) {
        func color(_ key: String, _ standard: String) -> Color { Color(hex: cores?[key]) ?? Color(hex: standard)! }
        back = color("fundo", "#ffffff")
        side = color("lado", "#f1edff")
        line = color("borda", "#b9b0dd")
        text = color("texto", "#443f5c")
        soft = color("suave", "#6a6485")
        mood = color("humor", "#ffe8a3")
        onMood = color("sobreHumor", "#443f5c")
    }
}

extension Color {
    init?(hex: String?) {
        guard let hex, hex.hasPrefix("#"), hex.count == 7, let n = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
    }
}

/// Respiro da letra até a borda: 16 no reto e 14 da curva do canto, que no iPhone mede uns 28.
private let margin: CGFloat = 18

/// O que o lado do humor mostra, já decidido: humor de hoje, de outro dia, sem humor ou convite.
private struct Side {
    enum Face { case open(String), ring(String, Color), dashed(String) }

    var top = ""
    var face: Face
    var title = ""
    var topic = ""
    var below = ""
    var news = false
    var back: Color
    var text: Color
    var soft: Color

    /// A cor cheia é só do humor de hoje; o de outro dia fica num fundo neutro, com a cor em volta do emoji e a data.
    static func mood(_ now: Moment, _ look: Look, neutral: Color) -> Side {
        guard let mood = now.data.humor else {
            return Side(
                top: now.news ? Moment.newsText : now.who, face: .dashed("–"), title: "Sem humor", below: "por enquanto", news: now.news,
                back: neutral, text: look.text, soft: look.soft
            )
        }
        let today = now.today(now.data.humorEm)
        return Side(
            top: now.news ? Moment.newsText : today || now.data.nome != nil ? now.who : "Último humor",
            face: today ? .open(mood.emoji) : .ring(mood.emoji, look.mood),
            title: mood.nome,
            topic: now.stale ? "" : now.data.assunto ?? "",
            below: now.hour(now.data.humorEm),
            news: now.news,
            back: today ? look.mood : neutral,
            text: today ? look.onMood : look.text,
            soft: today ? look.onMood : look.soft
        )
    }
}

/// Sem login, sem par ou com a chave trocada: só um convite pra abrir o app.
private struct Invite {
    let title, about: String
    let sign: String
    var hint: String { title == "Escolha a pessoa" ? "Segure e edite" : "Toque pra abrir" }

    init?(_ estado: String) {
        sign = ["sem_login", "sem_par"].contains(estado) ? "+" : "?"
        if estado == "escolher" {
            (title, about) = ("Escolha a pessoa", "A conexão deste widget acabou. Toque e segure, Editar widget, e escolha outra.")
            return
        }
        switch estado {
        case "ok": return nil
        case "sem_login": (title, about) = ("Entre no app", "O humor e os recados de vocês aparecem aqui.")
        case "sem_par": (title, about) = ("Convide seu par", "O widget começa quando vocês dois confirmam o namoro.")
        default: (title, about) = ("Confira seu par", "Abra o app pra conferir se é a mesma pessoa.")
        }
    }

    func side(_ look: Look, short: Bool) -> Side {
        Side(
            top: "Moodômetro", face: .dashed(sign), title: short ? title : "", below: short ? hint : "",
            back: look.side, text: look.text, soft: look.soft
        )
    }
}

struct HumorView: View {
    let now: Moment

    var body: some View {
        let look = Look(now.data.cores)
        let side = Invite(now.data.estado)?.side(look, short: true) ?? .mood(now, look, neutral: look.back)
        SideView(side: side, title: 18, right: 12).paper(side.back)
    }
}

struct RecadoView: View {
    let now: Moment

    var body: some View {
        let look = Look(now.data.cores)
        let invite = Invite(now.data.estado)
        let side = invite?.side(look, short: false) ?? .mood(now, look, neutral: look.side)
        GeometryReader { area in
            let width = area.size.width * 0.37
            HStack(spacing: 0) {
                SideView(side: side, title: 16, right: 8).frame(width: width)
                note(look, invite)
            }
            .paper {
                HStack(spacing: 0) {
                    side.back.frame(width: width)
                    invite == nil ? look.back : look.side
                }
            }
        }
    }

    @ViewBuilder private func note(_ look: Look, _ invite: Invite?) -> some View {
        let note = now.data.recado
        if let invite {
            NoteView(top: invite.title, body: invite.about, below: invite.hint, look: look, strong: false, heading: true)
        } else if now.data.recadoEscondido == true {
            NoteView(top: "Mural", body: "O recado fica só no app.", look: look, strong: false)
        } else if let note, !now.stale {
            NoteView(top: note.meu ? "Mural · você" : "Mural", body: text(note), below: now.hour(note.em), look: look, strong: true)
                .privacySensitive()
        } else {
            let body = note == nil ? "Nenhum recado ainda. Toque pra escrever o primeiro." : "Abra o app pra ver os recados."
            NoteView(top: "Mural", body: body, look: look, strong: false)
        }
    }

    /// Foto não entra no widget: só avisa que tem uma.
    private func text(_ note: Snapshot.Note) -> String {
        let body = [note.texto, note.emoji ?? ""].filter { !$0.isEmpty }.joined(separator: " ")
        if note.desenho == true { return "✏️ Um desenho no mural" }
        guard note.foto else { return body }
        return body.isEmpty ? "📷 Uma foto no mural" : "📷 " + body
    }
}

struct DesenhoView: View {
    /// O papel do desenho é sempre este, em qualquer tema: quem manda e quem recebe veem a mesma coisa.
    static let paper = Color(hex: "#FFFDF8")!
    static let ink = Color(hex: "#3D3A4E")!

    let now: Moment

    var body: some View {
        let look = Look(now.data.cores)
        if let invite = Invite(now.data.estado) {
            SideView(side: invite.side(look, short: true), title: 18, right: 12).paper(look.side)
        } else if let drawing = now.data.desenho, !now.stale {
            StrokesView(strokes: drawing.tracos)
                .padding(8)
                .opacity(now.today(drawing.em) ? 1 : 0.45)
                .privacySensitive()
                // Abre um vão nos traços embaixo da hora. Uma etiqueta da cor do papel sumiria na tela de início transparente.
                .overlay(alignment: .topLeading) {
                    hour(drawing).hidden().background(Capsule()).padding(hourAt).blendMode(.destinationOut)
                }
                .compositingGroup()
                .overlay(alignment: .topLeading) { hour(drawing).padding(hourAt) }
                .paper(Self.paper)
        } else {
            let side = Side(
                top: now.news ? Moment.newsText : "Desenhos", face: .dashed("✎"), title: "Sem desenho",
                below: now.data.desenho == nil ? "Toque pra mandar" : "Toque pra abrir", news: now.news, back: look.back, text: look.text, soft: look.soft
            )
            SideView(side: side, title: 18, right: 12).paper(look.back)
        }
    }

    /// A etiqueta tem 8 de folga na esquerda e 3 em cima: descontada, a letra cai na margem.
    private let hourAt = EdgeInsets(top: margin - 5, leading: margin - 8, bottom: 0, trailing: margin - 8)

    private func hour(_ drawing: Snapshot.Drawing) -> some View {
        HourText(now.news ? Moment.newsText : now.hour(drawing.em)).foregroundColor(Self.ink).padding(.horizontal, 8).padding(.vertical, 3)
    }
}

/// Os traços vêm num quadrado de 1000 por 1000 (WidgetDrawing, em widget-snapshot.ts).
struct StrokesView: View {
    let strokes: [Snapshot.Stroke]
    /// Tela de bloqueio: todos os traços na cor do sistema.
    var single = false
    /// Aproxima até o desenho encostar nas bordas: no espaço pequeno, o papel vazio em volta só atrapalha.
    var trim = false

    var body: some View {
        Canvas { canvas, size in
            let area = trim ? used : CGRect(x: 0, y: 0, width: 1000, height: 1000)
            let scale = min(size.width / area.width, size.height / area.height)
            canvas.translateBy(x: size.width / 2 - area.midX * scale, y: size.height / 2 - area.midY * scale)
            canvas.scaleBy(x: scale, y: scale)
            for stroke in strokes where stroke.p.count > 1 {
                canvas.stroke(
                    Self.curve(stroke.p),
                    with: single ? .foreground : .color(Color(hex: stroke.c) ?? DesenhoView.ink),
                    // Espremido, um traço fino sumiria.
                    style: StrokeStyle(lineWidth: single ? max(stroke.e, 1.6 / scale) : stroke.e, lineCap: .round, lineJoin: .round)
                )
            }
        }
    }

    /// O pedaço do papel que tem traço, com folga pra espessura. Nunca menor que um quinto: um ponto não vira uma bola.
    private var used: CGRect {
        var box = CGRect.null
        for stroke in strokes {
            for i in stride(from: 0, to: stroke.p.count - 1, by: 2) {
                box = box.union(CGRect(x: stroke.p[i], y: stroke.p[i + 1], width: 0, height: 0).insetBy(dx: -stroke.e, dy: -stroke.e))
            }
        }
        guard !box.isNull else { return CGRect(x: 0, y: 0, width: 1000, height: 1000) }
        return box.insetBy(dx: min(0, (box.width - 200) / 2), dy: min(0, (box.height - 200) / 2))
    }

    /// Passa pelo meio de cada par de pontos: a linha sai redonda, como na tela de desenhar.
    private static func curve(_ p: [Double]) -> Path {
        var path = Path()
        var last = CGPoint(x: p[0], y: p[1])
        path.move(to: last)
        for i in stride(from: 2, to: p.count - 1, by: 2) {
            let next = CGPoint(x: p[i], y: p[i + 1])
            path.addQuadCurve(to: CGPoint(x: (last.x + next.x) / 2, y: (last.y + next.y) / 2), control: last)
            last = next
        }
        // Um ponto só também aparece: a ponta redonda desenha a bolinha.
        path.addLine(to: CGPoint(x: last.x, y: last.y + 0.01))
        return path
    }
}

private struct SideView: View {
    let side: Side
    let title: CGFloat
    let right: CGFloat

    var body: some View {
        // Sem altura pra tudo (letra grande do sistema), o emoji encolhe, depois sai o assunto e por fim o topo.
        ViewThatFits(in: .vertical) {
            // Uma a uma: com ForEach aqui dentro o widget quebra no iOS 26.
            content(top: true, topic: true, emoji: 40)
            content(top: true, topic: true, emoji: 36)
            content(top: true, topic: true, emoji: 32)
            content(top: true, topic: true, emoji: 28)
            content(top: true, topic: false, emoji: 40)
            content(top: true, topic: false, emoji: 34)
            content(top: true, topic: false, emoji: 28)
            content(top: false, topic: false, emoji: 36, tight: true)
            content(top: false, topic: false, emoji: 28, tight: true)
        }
        .privacySensitive()
        .padding(EdgeInsets(top: margin, leading: margin, bottom: margin, trailing: right))
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    /// `tight`: sem altura, os respiros encolhem junto.
    private func content(top: Bool, topic: Bool, emoji: CGFloat, tight: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if top, side.news {
                HourText(side.top).foregroundColor(side.soft)
            } else if top {
                Text(side.top).small().foregroundColor(side.soft)
            }
            Spacer(minLength: tight ? 2 : 6)
            face(emoji)
            if !side.title.isEmpty { heading(topic: topic).padding(.top, tight ? 2 : 4) }
            // A novidade não some por falta de altura: fica no lugar da hora.
            if !side.below.isEmpty { HourText(!top && side.news ? side.top : side.below).foregroundColor(side.soft).padding(.top, tight ? 3 : 8) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// O nome do humor é o principal: diminui até 60% e, se ainda não couber, usa duas linhas no lugar do assunto.
    private func heading(topic: Bool) -> some View {
        ViewThatFits(in: .horizontal) {
            ForEach([1, 0.9, 0.8, 0.7, 0.6], id: \.self) { (scale: CGFloat) in
                VStack(alignment: .leading, spacing: 0) {
                    Text(side.title).scaled(title * scale, .bold).lineLimit(1).fixedSize().foregroundColor(side.text)
                    if topic, !side.topic.isEmpty {
                        Text(side.topic).small().foregroundColor(side.soft).frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
            Text(side.title).scaled(title * 0.8, .bold).lineLimit(2).minimumScaleFactor(0.6).foregroundColor(side.text)
        }
    }

    @ViewBuilder private func face(_ size: CGFloat) -> some View {
        switch side.face {
        case .open(let emoji):
            // A linha do emoji é mais alta que ele e o desenho começa uns 2 pra dentro: desconta os dois, pra alinhar com a letra.
            Text(emoji).font(.system(size: size)).fixedSize().keepingEmoji().frame(height: size).offset(x: -2)
        case .ring(let emoji, let color):
            circle(Text(emoji).font(.system(size: size * 0.62)).keepingEmoji(), size * 1.1, color, StrokeStyle(lineWidth: 4))
        case .dashed(let sign):
            circle(Text(sign).font(.system(size: size * 0.6, design: .rounded)).foregroundColor(side.soft), size * 1.1, side.soft.opacity(0.6), StrokeStyle(lineWidth: 2, dash: [5, 4]))
        }
    }

    private func circle(_ inside: some View, _ size: CGFloat, _ color: Color, _ style: StrokeStyle) -> some View {
        Circle().inset(by: 2).stroke(color, style: style).frame(width: size, height: size).overlay(inside)
    }
}

private struct NoteView: View {
    let top: String
    let text: String
    var below = ""
    let look: Look
    let strong: Bool
    var heading = false

    init(top: String, body: String, below: String = "", look: Look, strong: Bool, heading: Bool = false) {
        (self.top, text, self.below, self.look, self.strong, self.heading) = (top, body, below, look, strong, heading)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if heading {
                Text(top).scaled(16, .bold).lineLimit(1).minimumScaleFactor(0.75).foregroundColor(look.text)
            } else {
                Text(top).small().foregroundColor(look.soft)
            }
            Text(text).scaled(strong ? 16 : 14, strong ? .medium : .regular).keepingEmoji(strong ? look.text : look.soft)
            Spacer(minLength: 0)
            if !below.isEmpty { HourText(below).foregroundColor(look.soft) }
        }
        .padding(EdgeInsets(top: margin, leading: 16, bottom: margin, trailing: margin))
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// A hora nunca corta: perde o "hoje," (ou o dia da semana) e, em último caso, diminui.
private struct HourText: View {
    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            Text(text).scaled(13, .regular).lineLimit(1).fixedSize()
            Text(text.components(separatedBy: ", ").last ?? text).scaled(13, .regular).lineLimit(1).minimumScaleFactor(0.5)
        }
    }
}

/// Letra arredondada do sistema, no tamanho da folha de desenho, que cresce com o ajuste de letra do iPhone.
private struct Scaled: ViewModifier {
    @ScaledMetric private var size: CGFloat
    private let weight: Font.Weight

    init(_ size: CGFloat, _ weight: Font.Weight) {
        _size = ScaledMetric(wrappedValue: size)
        self.weight = weight
    }

    func body(content: Content) -> some View {
        content.font(.system(size: size, weight: weight, design: .rounded))
    }
}

/// Na tela inicial tingida ou transparente o iPhone usa só a transparência de cada ponto, e um emoji vira um borrão branco.
/// Trocar claridade por transparência devolve o desenho dele; a letra precisa estar branca pra continuar inteira.
private struct KeepingEmoji: ViewModifier {
    @Environment(\.widgetRenderingMode) private var mode
    let color: Color?

    @ViewBuilder func body(content: Content) -> some View {
        if mode == .accented {
            content.foregroundColor(.white).luminanceToAlpha()
        } else {
            content.foregroundColor(color)
        }
    }
}

private extension View {
    func keepingEmoji(_ color: Color? = nil) -> some View { modifier(KeepingEmoji(color: color)) }

    func scaled(_ size: CGFloat, _ weight: Font.Weight) -> some View {
        modifier(Scaled(size, weight))
    }

    func paper(_ color: Color) -> some View { paper { color } }

    /// Do iOS 17 em diante o fundo é declarado à parte, pra o sistema poder tirar em modo de espera e telas tingidas.
    @ViewBuilder func paper(@ViewBuilder _ back: () -> some View) -> some View {
        if #available(iOS 17, *) {
            containerBackground(for: .widget, content: back)
        } else {
            background(back())
        }
    }
}

private extension Text {
    func small() -> some View { scaled(13, .medium).lineLimit(1).minimumScaleFactor(0.85) }
}
