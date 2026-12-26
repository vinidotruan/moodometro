import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AvatarComponent, ButtonComponent, Mood, moodColor, MoodIconComponent } from '../../lib/ui';
import { AskService } from '../core/ask.service';
import { AuthService } from '../core/auth/auth.service';
import { PRIVACY_URL } from '../core/config';
import { DataService, MOOD_PHOTO_MAX_CHARS, MOOD_PHOTO_SIZE, PROFILE_PHOTO_MAX_CHARS, PROFILE_PHOTO_SIZE } from '../core/data.service';
import { sendProblem } from '../core/offense';
import { fileToPhoto } from '../core/photo';
import { FoguinhoService } from '../core/foguinho.service';
import { OlhinhosService } from '../core/olhinhos.service';
import { HapticsService } from '../core/haptics.service';
import { ThemeService } from '../core/theme.service';
import { ToastService } from '../core/toast.service';
import { WidgetService } from '../core/widget.service';
import { LockSettingsComponent } from '../components/lock-settings.component';

@Component({
  selector: 'mm-perfil-page',
  imports: [AvatarComponent, ButtonComponent, LockSettingsComponent, MoodIconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mm-page">
      <h1 class="mm-h1">Perfil</h1>

      @if (auth.user(); as u) {
        <section class="card">
          <label class="photo-btn me" [attr.aria-busy]="savingPhoto() ? true : null">
            <mm-avatar aria-hidden="true" [name]="u.name" [photo]="data.myPhoto()" [size]="64" [class.saving]="savingPhoto()" />
            <span class="cam" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            </span>
            <span class="mm-sr-only">{{ data.myPhoto() ? 'Trocar a foto de perfil' : 'Escolher uma foto de perfil' }}</span>
            <input type="file" accept="image/*" class="mm-sr-only" [disabled]="savingPhoto()" (change)="pickMyPhoto($event)" />
          </label>
          <div style="min-width:0">
            <div class="uname">{{ data.myName() }}</div>
            <div class="mm-muted" style="overflow:hidden;text-overflow:ellipsis">{{ '@' + u.username }}</div>
            @if (auth.isDemo) {
              <div class="mm-muted" style="font-size:var(--mm-text-xs)">Conta da demo (só neste navegador)</div>
            }
            @if (data.myPhoto()) {
              <button type="button" class="mini" [disabled]="savingPhoto()" aria-label="Remover a foto de perfil" (click)="clearMyPhoto()">Remover foto</button>
            } @else {
              <div class="mm-muted" style="font-size:var(--mm-text-xs)">Toque no círculo pra pôr uma foto. Só quem está conectado com você vê.</div>
            }
          </div>
        </section>
      }

      <h2 class="mm-h2">Tema</h2>
      <div class="themes" role="group" aria-label="Tema">
        @for (t of theme.themes; track t.id) {
          <button type="button" [attr.aria-pressed]="theme.theme() === t.id" [attr.data-haptic]="theme.theme() === t.id ? null : ''" (click)="theme.pick(t.id, $any($event.currentTarget).querySelector('.swatch'))">
            <span class="swatch" aria-hidden="true" [style.background]="t.bg"><span [style.background]="t.primary"></span></span>
            <span class="tname">{{ t.label }}<small>{{ t.dark ? 'escuro' : 'claro' }}</small></span>
          </button>
        }
      </div>

      @if (haptics.supported) {
        <button type="button" class="switch" role="switch" [attr.aria-checked]="haptics.enabled()" (click)="haptics.toggle()">
          <span>Vibrar ao tocar</span>
          <span class="track" aria-hidden="true"></span>
        </button>
      }
      <button type="button" class="switch" role="switch" data-haptic [attr.aria-checked]="foguinho.on()" (click)="foguinho.toggle()">
        <span>Foguinho no mural<small>Conta os dias seguidos com recado dos dois. Desligado, some só da sua tela.</small></span>
        <span class="track" aria-hidden="true"></span>
      </button>
      <button type="button" class="switch" role="switch" data-haptic [attr.aria-checked]="olhinhos.on()" (click)="olhinhos.toggle()">
        <span>Mostrar quando eu abro muito o mural<small>No namoro: se você abrir o mural mais de 10 vezes sem a pessoa postar, ela vê uns olhinhos. Desligado, este aparelho nem conta.</small></span>
        <span class="track" aria-hidden="true"></span>
      </button>
      @if (widget.supported) {
        <button type="button" class="switch" role="switch" data-haptic [attr.aria-checked]="widget.showNote()" (click)="widget.showNote.set(!widget.showNote())">
          <span>Mostrar recado e assunto no widget<small>O widget fica na tela inicial: quem pegar o celular consegue ler.</small></span>
          <span class="track" aria-hidden="true"></span>
        </button>
        <mm-lock-settings />
      }

      <h2 class="mm-h2">Meus humores</h2>
      <p class="mm-muted">
        Dá um nome do seu jeito pra cada humor. Toque na carinha pra usar uma foto sua: quem vê seu humor vê a foto. Ela fica guardada neste aparelho.
      </p>
      @for (m of data.moods(); track m.id) {
        <div class="mood-row">
          <label class="photo-btn" [attr.aria-label]="'Foto do humor ' + m.label">
            <mm-mood-icon [mood]="m.id" [def]="m" [size]="36" [photoSize]="44" [style.color]="moodColor(m.id)" />
            <!-- Câmera pequena no canto: avisa que a carinha é tocável. -->
            <span class="cam" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            </span>
            <input type="file" accept="image/*" class="mm-sr-only" (change)="pickPhoto(m.id, $event)" />
          </label>
          <label class="mm-sr-only" [attr.for]="'mood-' + m.id">Nome do humor {{ m.label }}</label>
          <input class="mm-input" data-saved [id]="'mood-' + m.id" [value]="m.label" maxlength="30" (change)="rename(m.id, m.label, $any($event.target))" />
          @if (m.photo) {
            <button type="button" class="mini" (click)="clearPhoto(m.id)">Remover foto</button>
          }
          @if (m.custom) {
            <button type="button" class="mini" (click)="remove(m.id, m.label)">Apagar</button>
          }
        </div>
      }

      @if (data.canCustomizeMoods) {
        <form class="add" (submit)="$event.preventDefault(); add(emoji, nome)">
          <label class="mm-sr-only" for="novo-emoji">Emoji do novo humor</label>
          <input #emoji id="novo-emoji" class="mm-input emoji" maxlength="8" placeholder="🙂" />
          <label class="mm-sr-only" for="novo-nome">Nome do novo humor</label>
          <input #nome id="novo-nome" class="mm-input" maxlength="30" placeholder="Novo humor" />
          <mm-button type="submit" variant="secondary">Adicionar</mm-button>
        </form>
      }

      @if (data.blocked().length) {
        <h2 class="mm-h2">Pessoas bloqueadas</h2>
        <p class="mm-muted">Ninguém daqui consegue te adicionar, e nem fica sabendo do bloqueio.</p>
        @for (b of data.blocked(); track b.id) {
          <div class="blocked">
            <span>{{ b.name }}</span>
            <button type="button" class="mini" [attr.aria-label]="'Desbloquear ' + b.name" (click)="unblock(b.id)">Desbloquear</button>
          </div>
        }
      }

      @if (!auth.isDemo) {
        <h2 class="mm-h2">Sua chave</h2>
        <p class="mm-muted">
          O que você escreve só abre no seu aparelho e no de quem você escolhe. Pra entrar em outro aparelho, você precisa do código de recuperação.
        </p>
        <mm-button variant="secondary" [block]="true" (click)="newCode()">Gerar código novo</mm-button>
      }

      <div style="display:flex;flex-direction:column;gap:12px;margin-top:8px">
        @if (data.canReset) {
          <mm-button variant="ghost" [block]="true" (click)="reset()">Resetar dados da demo</mm-button>
        }
        <mm-button variant="secondary" size="lg" [block]="true" [loading]="leaving()" (click)="signOut()">Sair</mm-button>
        <a class="delete calm" [href]="privacyUrl" target="_blank" rel="noopener">Segurança e privacidade</a>
        <a class="delete" routerLink="/excluir-conta">Excluir conta</a>
      </div>
    </div>
  `,
  styles: `
    .card {
      display: flex; align-items: center; gap: var(--mm-space-3); padding: var(--mm-space-4);
      border-radius: var(--mm-radius-md); background: var(--mm-surface); border: var(--mm-border-width) solid var(--mm-card-border);
      box-shadow: var(--mm-shadow-md);
    }
    .uname { font-family: var(--mm-font-heading); font-weight: var(--mm-weight-heading); font-size: 1.0625rem; }
    .themes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--mm-space-3); }
    .themes button {
      display: flex; align-items: center; gap: var(--mm-space-3); min-height: 56px; padding: var(--mm-space-2) var(--mm-space-3);
      border-radius: var(--mm-radius-md); border: var(--mm-border-width) solid var(--mm-card-border);
      background: var(--mm-surface); color: var(--mm-text); box-shadow: var(--mm-shadow-sm);
      font: inherit; font-size: var(--mm-text-sm); font-weight: var(--mm-weight-label); text-align: left; cursor: pointer;
      transition: transform var(--mm-duration) var(--mm-ease);
    }
    .themes button:active { transform: scale(var(--mm-press)); }
    .themes button[aria-pressed='true'] { border-color: var(--mm-primary-strong); box-shadow: inset 0 0 0 1px var(--mm-primary-strong); font-weight: 700; }
    .swatch {
      width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%; display: grid; place-items: center;
      border: 1px solid var(--mm-border-strong);
    }
    .swatch span { width: 16px; height: 16px; border-radius: 50%; }
    .tname { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
    .tname small { font-size: 0.75rem; font-weight: 400; color: var(--mm-text-muted); }
    .switch {
      display: flex; align-items: center; justify-content: space-between; gap: var(--mm-space-3);
      min-height: 56px; padding: var(--mm-space-2) var(--mm-space-4);
      border-radius: var(--mm-radius-md); border: var(--mm-border-width) solid var(--mm-card-border);
      background: var(--mm-surface); color: var(--mm-text); box-shadow: var(--mm-shadow-sm);
      font: inherit; font-size: var(--mm-text-sm); font-weight: var(--mm-weight-label); text-align: left; cursor: pointer;
    }
    .track {
      position: relative; width: 46px; height: 28px; flex-shrink: 0; border-radius: var(--mm-radius-pill);
      background: var(--mm-text-muted); transition: background var(--mm-duration) var(--mm-ease);
    }
    .track::after {
      content: ''; position: absolute; top: 4px; left: 4px; width: 20px; height: 20px; border-radius: 50%;
      background: var(--mm-surface); transition: transform 220ms var(--mm-ease);
    }
    .switch small { display: block; font-size: 0.75rem; font-weight: 400; color: var(--mm-text-muted); text-align: left; }
    .switch[aria-checked='true'] .track { background: var(--mm-primary-strong); }
    .switch[aria-checked='true'] .track::after { transform: translateX(18px); }
    .mood-row { display: flex; align-items: center; gap: var(--mm-space-3); }
    .mood-row .mm-input, .add .mm-input { flex: 1; min-width: 0; }
    /* Área de toque cheia (44px) mesmo com o emoji menor; a foto ocupa a área toda. */
    .photo-btn {
      position: relative; display: grid; place-items: center; width: var(--mm-touch); height: var(--mm-touch);
      border-radius: 50%; cursor: pointer; flex-shrink: 0;
      transition: transform var(--mm-duration) var(--mm-ease);
    }
    .photo-btn.me { width: 64px; height: 64px; }
    .photo-btn.me .mm-sr-only { pointer-events: none; }
    .saving { opacity: 0.5; }
    .card .mini { padding: 10px 0; margin-bottom: -10px; }
    .photo-btn:active { transform: scale(var(--mm-press)); }
    .cam {
      position: absolute; right: -3px; bottom: -3px; width: 20px; height: 20px; border-radius: 50%;
      display: grid; place-items: center;
      background: var(--mm-surface); color: var(--mm-text-muted);
      border: var(--mm-border-width) solid var(--mm-card-border); box-shadow: var(--mm-shadow-sm);
    }
    .photo-btn:focus-within { outline: 2px solid var(--mm-focus); outline-offset: 2px; }
    .mini {
      border: 0; background: none; padding: 4px; flex-shrink: 0; cursor: pointer;
      color: var(--mm-primary-strong); font: inherit; font-size: var(--mm-text-xs); font-weight: 700;
    }
    .blocked { display: flex; align-items: center; justify-content: space-between; gap: var(--mm-space-3); min-height: var(--mm-touch); }
    .blocked span { min-width: 0; overflow-wrap: anywhere; }
    .blocked .mini { min-height: var(--mm-touch); }
    .delete {
      align-self: center; min-height: var(--mm-touch); display: inline-flex; align-items: center;
      font-size: var(--mm-text-sm); font-weight: 700; color: var(--mm-danger);
    }
    .calm { color: var(--mm-primary-strong); }
    .add { display: flex; align-items: center; gap: var(--mm-space-2); }
    .add .mm-input.emoji { flex: 0 0 3.5rem; text-align: center; }
  `,
})
export class PerfilPage {
  protected readonly auth = inject(AuthService);
  protected readonly data = inject(DataService);
  protected readonly theme = inject(ThemeService);
  protected readonly haptics = inject(HapticsService);
  protected readonly foguinho = inject(FoguinhoService);
  protected readonly olhinhos = inject(OlhinhosService);
  protected readonly widget = inject(WidgetService);
  private readonly toast = inject(ToastService);
  private readonly ask = inject(AskService);
  private readonly router = inject(Router);

  protected readonly initial = computed(() => (this.data.myName() || '?').charAt(0).toUpperCase());
  protected readonly savingPhoto = signal(false);
  protected readonly moodColor = moodColor;
  protected readonly privacyUrl = PRIVACY_URL;

  protected async pickMyPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) await this.saveMyPhoto(() => fileToPhoto(file, PROFILE_PHOTO_SIZE, PROFILE_PHOTO_MAX_CHARS), 'Não deu pra usar essa foto');
  }

  protected clearMyPhoto(): Promise<void> {
    return this.saveMyPhoto(async () => null, 'Não deu pra remover a foto agora. Tenta de novo?');
  }

  private async saveMyPhoto(photo: () => Promise<string | null>, problem: string): Promise<void> {
    if (this.savingPhoto()) return;
    this.savingPhoto.set(true);
    try {
      await this.data.setMyPhoto(await photo());
    } catch (e) {
      // Só as minhas mensagens são pra pessoa ler; as do banco, não.
      this.toast.show(e instanceof Error && !('code' in e) && e.message ? e.message : problem);
    } finally {
      this.savingPhoto.set(false);
    }
  }

  protected async pickPhoto(id: Mood, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      await this.data.setMoodPhoto(id, await fileToPhoto(file, MOOD_PHOTO_SIZE, MOOD_PHOTO_MAX_CHARS));
    } catch (e) {
      this.toast.show(e instanceof Error ? e.message : 'Não deu pra usar essa foto');
    }
  }

  protected async clearPhoto(id: Mood): Promise<void> {
    try {
      await this.data.setMoodPhoto(id, null);
    } catch {
      this.toast.show('Não deu pra remover a foto agora. Tenta de novo?');
    }
  }

  protected async rename(id: Mood, label: string, field: HTMLInputElement): Promise<void> {
    try {
      await this.data.renameMood(id, field.value);
    } catch (e) {
      field.value = label;
      this.toast.show(sendProblem(e, 'Não deu pra mudar o nome agora. Tenta de novo?'));
    }
  }

  protected async add(emoji: HTMLInputElement, nome: HTMLInputElement): Promise<void> {
    if (!nome.value.trim()) {
      this.toast.show('Dá um nome pro humor');
      return;
    }
    try {
      await this.data.addMood(nome.value, emoji.value);
    } catch (e) {
      this.toast.show(sendProblem(e, 'Não deu pra adicionar agora. Tenta de novo?'));
      return;
    }
    emoji.value = nome.value = '';
    this.toast.show('Humor adicionado');
  }

  protected async remove(id: Mood, label: string): Promise<void> {
    if (!(await this.ask.confirm(`Apagar o humor "${label}"?`, 'Apagar'))) return;
    await this.data.removeMood(id);
  }

  protected reset(): void {
    this.data.reset();
    this.toast.show('Dados da demo resetados');
  }

  protected async unblock(id: string): Promise<void> {
    try {
      await this.data.unblockPerson(id);
      this.toast.show('Pessoa desbloqueada');
    } catch {
      this.toast.show('Não deu pra desbloquear agora. Tenta de novo?');
    }
  }

  protected newCode(): void {
    if (!confirm('Gerar um código novo? O antigo para de funcionar quando você terminar.')) return;
    void this.router.navigate(['/chave'], { queryParams: { trocar: 1 } });
  }

  protected readonly leaving = signal(false);

  protected async signOut(): Promise<void> {
    if (!this.auth.isDemo && !confirm('Sair apaga a chave deste aparelho. Pra entrar de novo, você vai precisar do código. Não achou ele? Gera um novo no Perfil antes de sair.')) return;
    this.leaving.set(true);
    try {
      if (!(await this.data.signOut())) {
        if (!confirm('Tem coisa que você salvou e ainda não foi enviada, por falta de internet. Se sair agora, ela se perde. Sair mesmo assim?')) return;
        await this.data.signOut(true);
      }
      await this.router.navigateByUrl('/entrar');
    } finally {
      this.leaving.set(false);
    }
  }
}
