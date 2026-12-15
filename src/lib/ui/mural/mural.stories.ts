import type { Meta, StoryObj } from '@storybook/angular-vite';
import { MuralComponent, MuralNote } from './mural.component';

const NOTES: MuralNote[] = [
  { id: '3', text: 'Comprei aquele chá que você gosta', emoji: '🍵', reaction: '🥰', mine: true, when: 'há 5 min' },
  { id: '2', text: 'Boa sorte na reunião hoje. Vai dar tudo certo!', reaction: '💜', mine: false, when: 'há 2 h' },
  { id: '1', text: 'Saudade.', mine: false, when: 'ontem' },
];

const meta: Meta<MuralComponent> = {
  title: 'Componentes/Mural',
  component: MuralComponent,
  tags: ['autodocs'],
  argTypes: { post: { action: 'post' }, react: { action: 'react' }, remove: { action: 'remove' } },
  args: { partnerName: 'Lucas', notes: NOTES },
  render: (args) => ({
    props: args,
    template: `<div style="max-width:360px"><mm-mural [notes]="notes" [partnerName]="partnerName" (post)="post($event)" (react)="react($event)" (remove)="remove($event)" /></div>`,
  }),
};
export default meta;
type Story = StoryObj<MuralComponent>;

export const ComRecados: Story = { name: 'Com recados' };
export const Vazio: Story = { args: { notes: [] } };
