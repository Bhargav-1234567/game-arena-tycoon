import { Vector3, type Camera } from 'three';
import { RESOURCE_METERS, type ResourceKey } from '../resources/ResourceMeters.ts';

export interface ResourceFault {
  resource?: ResourceKey;
  icon?: string;
  title: string;
  detail: string;
}

export interface EquipmentAlert {
  id: string;
  name: string;
  position: Vector3;
  faults: ResourceFault[];
}

export class EquipmentAlerts {
  private readonly root = document.createElement('div');
  private readonly panel = document.createElement('section');
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly projected = new Vector3();
  private selected?: string;
  private signature = '';
  onOpenResource?: (key: ResourceKey) => void;

  constructor(parent: HTMLElement) {
    this.root.className = 'equipment-alerts';
    this.panel.className = 'equipment-alert-panel';
    this.panel.setAttribute('role', 'region');
    this.panel.setAttribute('aria-label', 'Equipment issue');
    this.panel.id = 'equipment-alert-panel';
    this.panel.hidden = true;
    this.root.append(this.panel);
    parent.append(this.root);
    document.addEventListener('pointerdown', event => {
      if (this.selected && event.target instanceof Node && !this.root.contains(event.target)) this.close();
    });
    document.addEventListener('keydown', event => {
      if (this.selected && event.key === 'Escape') this.close(true);
    });
  }

  private close(restoreFocus = false): void {
    if (this.selected) {
      const button = this.buttons.get(this.selected);
      button?.setAttribute('aria-expanded', 'false');
      if (restoreFocus) button?.focus();
    }
    this.selected = undefined;
    this.panel.hidden = true;
  }

  private show(alert: EquipmentAlert): void {
    this.panel.replaceChildren();
    const header = document.createElement('header');
    const name = document.createElement('strong');
    name.textContent = alert.name;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'equipment-alert-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close equipment issue');
    close.onclick = () => this.close(true);
    header.append(name, close);
    this.panel.append(header);
    for (const fault of alert.faults) {
      const row = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = fault.title;
      const description = document.createElement('p');
      description.textContent = fault.detail;
      row.append(title, description);
      const resource = fault.resource;
      if (resource) {
        const link = document.createElement('button');
        link.type = 'button';
        link.textContent = 'Open ' + RESOURCE_METERS[resource].name;
        link.className = 'staff-action-btn';
        link.onclick = () => { this.close(); this.onOpenResource?.(resource); };
        row.append(link);
      }
      this.panel.append(row);
    }
    this.panel.hidden = false;
  }

  update(alerts: readonly EquipmentAlert[], camera: Camera): void {
    const visible = new Set<string>();
    const width = this.root.clientWidth, height = this.root.clientHeight;
    for (const alert of alerts) {
      const fault = alert.faults[0];
      if (!fault) continue;
      this.projected.copy(alert.position).project(camera);
      const { x, y, z } = this.projected;
      if (Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(z) > 1) continue;
      const px = (x + 1) * width / 2, py = (1 - y) * height / 2;
      visible.add(alert.id);
      let button = this.buttons.get(alert.id);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'equipment-alert-icon';
        button.setAttribute('aria-controls', this.panel.id);
        button.setAttribute('aria-expanded', 'false');
        button.append(document.createElement('img'));
        this.root.insertBefore(button, this.panel);
        this.buttons.set(alert.id, button);
      }
      const img = button.querySelector('img')!;
      const icon = fault.icon ?? (fault.resource ? RESOURCE_METERS[fault.resource].icon : 'wrench');
      button.classList.toggle('equipment-alert-repair', icon === 'wrench');
      const path = '/assets/icons/game-icons/' + (icon === 'wrench' ? 'repair-light' : icon) + '.svg';
      if (img.getAttribute('src') !== path) img.src = path;
      img.alt = '';
      const label = alert.name + ' · ' + fault.title;
      if (button.title !== label) {
        button.title = label;
        button.setAttribute('aria-label', label);
      }
      button.style.left = px + 'px';
      button.style.top = py + 'px';
      button.onclick = () => {
        if (this.selected === alert.id) { this.close(); return; }
        this.close();
        this.selected = alert.id;
        button.setAttribute('aria-expanded', 'true');
        this.signature = '';
        this.show(alert);
        this.placePanel(px, py, width, height);
      };
      if (this.selected === alert.id) {
        const signature = JSON.stringify(alert.faults);
        if (this.signature !== signature) { this.signature = signature; this.show(alert); }
        this.placePanel(px, py, width, height);
      }
    }
    if (this.selected && !visible.has(this.selected)) this.close();
    for (const [id, button] of this.buttons) if (!visible.has(id)) {
      button.remove();
      this.buttons.delete(id);
    }
  }

  private placePanel(x: number, y: number, width: number, height: number): void {
    const panelWidth = this.panel.offsetWidth, panelHeight = this.panel.offsetHeight;
    this.panel.style.left = Math.max(8, Math.min(x - panelWidth / 2, width - panelWidth - 8)) + 'px';
    this.panel.style.top = Math.max(8, Math.min(y + 22, height - panelHeight - 8)) + 'px';
  }
}
