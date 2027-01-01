import './CoursePanel.css';

export class CoursePanel {
  private node = document.createElement('aside');
  private target?: HTMLElement;
  private previous = '';

  constructor(next: () => void, pause: () => void, skip: () => void) {
    this.node.className = 'course-panel';
    this.node.popover = 'manual';
    this.node.innerHTML = '<div><img alt=""><b></b><p aria-live="polite"></p></div><button>Later</button><button>Skip</button><button>Next</button>';
    this.node.querySelectorAll('button').forEach((button, index) => {
      button.type = 'button';
      button.onclick = event => { event.stopPropagation(); [pause, skip, next][index](); };
    });
    this.node.onpointerdown = event => event.stopPropagation();
  }

  hide() {
    this.target?.classList.remove('course-focus');
    this.target = undefined;
    this.previous = '';
    this.node.remove();
  }

  show(host: HTMLElement, heading: string, text: string, selector?: string, next = false, portrait = 'guide') {
    const target = selector ? host.querySelector<HTMLElement>(selector) ?? undefined : undefined;
    const key = [heading, text, next, portrait].join('/');
    if (this.target !== target || this.previous !== key) {
      this.target?.classList.remove('course-focus');
      target?.classList.add('course-focus');
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      this.target = target;
      this.previous = key;
      this.node.querySelector('img')!.src = '/assets/training/alex-' + portrait + '.png';
      this.node.querySelector('b')!.textContent = heading;
      this.node.querySelector('p')!.textContent = text;
      this.node.querySelectorAll('button')[2].hidden = !next;
    }
    if (this.node.parentElement !== host) host.append(this.node);
    if (this.node.showPopover && !this.node.matches(':popover-open')) this.node.showPopover();
    // Result messages have no focus target. Keep the upgrade action row clear
    // even when the player switches components while reading the message.
    const actions = host.querySelector('.um-actions, #upgrade-pc-btn, #upgrade-facility-btn, [data-provider-upgrade]');
    const rect = target?.getBoundingClientRect();
    const lower = !!rect && rect.top + rect.height / 2 > innerHeight / 2;
    const right = !!rect && rect.left + rect.width / 2 > innerWidth / 2;
    this.node.classList.toggle('course-top', lower || (!!actions && !!rect && !right));
    this.node.classList.toggle('course-left', right || (!!actions && !rect));
  }
}
