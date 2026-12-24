export interface Lesson {
  title: string;
  pages: readonly (readonly [portrait: string, text: string])[];
}

// Replay uses the same copy, but never performs a transaction or waits for a game event.
export const lessons = {
  move: { title: 'Find reception', pages: [
    ['welcome', 'Welcome! {move}'],
    ['guide', 'Walk behind the reception desk. Follow the arrow to your spot.'],
    ['guide', '{camera}']
  ] },
  reception: { title: 'Your first guest', pages: [
    ['guide', 'Choose Open lounge to start welcoming guests.'],
    ['guide', '{checkin} A hired receptionist can do this for you.'],
    ['happy', 'Each guest wants one activity. Check their icon. Guests waiting for PCs can let other requests through.']
  ] },
  collect: { title: 'Collect your earnings', pages: [
    ['cash', 'Stand beside a cash stack to collect it. {pile}'],
    ['happy', 'Payments count as earnings right away. Collect the stacks to put that money in your wallet.']
  ] },
  build: { title: 'Buy equipment', pages: [
    ['thinking', 'Check the price before stepping onto a glowing pad. {pad}'],
    ['guide', 'Stand still on the marked pad to pay. Step off to pause and keep your deposit.'],
    ['celebrate', 'That’s the basic loop! Find these lessons again under More → Training Center.']
  ] },
  vip: { title: 'VIP visits', pages: [
    ['vip', 'Look for the crown. Keep a counter staffed and working equipment available during the visit.'],
    ['cash', 'After a VIP pays, collect the special cash pile near reception. Their star bonus adds to popularity.']
  ] },
  upgrades: { title: 'Compare upgrades', pages: [
    ['thinking', 'Select a machine, then a component. Compare its current income and popularity with the next level.'],
    ['guide', 'Check power and cooling. If you want to upgrade, choose an affordable component and wait for it to finish. You can choose Later.'],
    ['celebrate', 'Upgrade complete! Compare the new rate and popularity bonus in the equipment panel.']
  ] },
  popularity: { title: 'Build popularity', pages: [
    ['proud', 'Satisfied guests and completed sessions build popularity. {stars}'],
    ['worried', 'A guest who leaves unserved costs 0.35 popularity. Check queues, breakdowns and power before buying ads.']
  ] },
  utilities: { title: 'Keep utilities running', pages: [
    ['guide', 'Open Utilities. Power and cooling show demand versus capacity. Water and supplies show what’s left.'],
    ['sweating', 'Equipment and people have separate cooling limits. Check your working AC units and their power supply.'],
    ['thirsty', 'Refill water before it runs out. Check pump power if the tank still has water but supply has stopped.'],
    ['restock', 'Check snacks and drinks separately. Refill the machine that is running low.']
  ] },
  maintenance: { title: 'Clean and repair', pages: [
    ['disgusted', 'When you see garbage, move close to it and stay until cleaning finishes. A cleaner can help.'],
    ['repair', 'A wrench means the machine needs attention. Select it to check service options or let a technician handle it.'],
    ['restock', 'An attendant can refill machines. Keep enough money available for supplies.']
  ] },
  alerts: { title: 'Resolve alerts', pages: [
    ['alert', 'Tap the systems indicator to find the affected resource. {fault}'],
    ['relieved', 'After a fix, check the meter again. If the warning remains, compare demand and capacity or check the remaining stock.']
  ] },
  expansion: { title: 'Unlock more space', pages: [
    ['excited', 'XP unlocks new options. Look for glowing pads. Counter two unlocks at level 5 and counter three at 15.'],
    ['guide', '{expand} New rooms marked Coming Soon have no purchases yet.']
  ] },
  staff: { title: 'Hire your team', pages: [
    ['manager', 'At XP level 5, select the Employee Room. Compare the hiring cost and ongoing wages before choosing a role.'],
    ['guide', 'Receptionists take available counters automatically. Cleaners clear litter, technicians repair machines and attendants restock.'],
    ['analyst', 'Check the team’s jobs and payroll before hiring more people or giving raises.']
  ] },
  office: { title: 'Advertise your lounge', pages: [
    ['manager', 'Select the Manager Office to plan campaigns and tournaments. Check free stations and queue length first.'],
    ['promote', 'Flyers unlock at level 1, newspaper at 5, web at 10 and TV at 20. {ad}'],
    ['analyst', 'Compare the campaign’s price, duration and traffic boost. More demand only helps if you can serve it.']
  ] },
  lab: { title: 'Game Lab and your library', pages: [
    ['gamer', 'Play a minigame in Game Lab. Your first five wins across all games each give one random PC part. {drops}'],
    ['excited', 'Find earned parts under More → Inventory. Compare the slot and tier before installing. One part serves one PC.'],
    ['thinking', 'In Store, check all six hardware requirements. Each installed game needs its own copy on that PC.'],
    ['proud', 'Compatible games can boost session income. Completed paid sessions count toward publisher interest in that game.']
  ] },
  tournament: { title: 'Host a tournament', pages: [
    ['host', 'From XP level 3, plan a community event in the office with four compatible working PCs. Check prize money and fees first.'],
    ['excited', '{arena} Cross the road to Tournament Plaza. Your lounge keeps running while you visit.'],
    ['guide', 'Inside, use pads to build and select equipment to upgrade between shows. Use the connecting door to return.'],
    ['thinking', 'Each new league takes ten events in the previous one. Country and International require the arena. Named games need four uninstalled permanent copies.'],
    ['vip', 'VIP chances rise with league rank. City brings one VIP, Country two and International three. Check VIP tips and vending sales.'],
    ['celebrate', 'Arena shows run eight minutes from admission through play, awards, departure and cleanup. Check the result and cooldown before rebooking.']
  ] },
  reports: { title: 'Read your daily results', pages: [
    ['analyst', 'Open Manage or the day report. Compare money earned with wages, supplies and purchases. Uncollected cash can still count as revenue.'],
    ['thinking', '{report} Check wait times and lost guests. Pick one improvement for tomorrow.'],
    ['proud', 'The lounge can stay open overnight. Expect fewer arrivals after dark.']
  ] }
} as const satisfies Record<string, Lesson>;
export type LessonId = keyof typeof lessons;
export const lessonIds = Object.keys(lessons) as LessonId[];
export const actionLabels = {
  arrived: 'Reach reception', opened: 'Open lounge', checked: 'Check in a guest',
  collected: 'Collect cash', built: 'Buy equipment', inspected: 'Inspect equipment',
  upgraded: 'Finish an upgrade', utilities: 'Open Utilities', staff: 'Visit Employee Room',
  office: 'Visit Manager Office', arena: 'Enter the arena', reports: 'Open Manage'
} as const;
export type TrainingAction = keyof typeof actionLabels;
export const setupActions: TrainingAction[] = ['arrived', 'opened', 'checked', 'collected', 'built'];
export const checkpoints: Partial<Record<LessonId, Partial<Record<number, TrainingAction>>>> = {
  move: { 1: 'arrived' }, reception: { 0: 'opened', 1: 'checked' },
  collect: { 0: 'collected' }, build: { 1: 'built' },
  upgrades: { 0: 'inspected', 1: 'upgraded' }, utilities: { 0: 'utilities' },
  staff: { 0: 'staff' }, office: { 0: 'office' }, tournament: { 1: 'arena' }, reports: { 0: 'reports' }
};
