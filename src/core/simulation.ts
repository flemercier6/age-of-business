import type { Balance } from '../config/balance';
import { createClient } from './client';
import { createEmployee, type Employee } from './employee';
import type { GameState, LastingEffect } from './gamestate';
import {
  amenityCashCostPerSec,
  chargesPerSec,
  deskOutput,
  divertedShare,
  expectedStaySec,
  grip,
  growth,
  hirings,
  hrCoverage,
  legalFeesPerSec,
  loanInstalment,
  marketingCashCostPerSec,
  moodOf,
  nextPayment,
  recruitBlocker,
  recruiters,
  recruits,
  staffed,
  strengthOf,
} from './selectors';
import type { EmployeeProfile } from './types';
import type { Zone } from './zone';

/**
 * Avance la simulation d'un pas de dt SECONDES.
 * Fonction pure côté logique (mute l'état passé), sans aucune dépendance
 * au rendu. C'est le coeur temps réel du jeu.
 */
export function tick(s: GameState, dt: number, b: Balance): void {
  if (s.gameOver || s.paused) return;

  const r = s.resources;
  const down = s.effects.outage > 0; // panne : ni clients, ni versements

  // 1) Travaux et formations en cours, puis production de TECH et de BRAND.
  for (const zone of s.zones) {
    zone.buildSecondsRemaining = Math.max(0, zone.buildSecondsRemaining - dt);
    train(s, zone, dt);
    const output = deskOutput(s, zone, b);
    if (zone.type === 'engineering') r.tech += b.zones.engineering.techPerSec * output * dt;
    // Les faux avis couvrent les campagnes, selon la protection.
    if (zone.type === 'marketing') r.brand += b.zones.marketing.brandPerSec * output * (1 - grip(s, 'smear', b)) * dt;
  }
  r.cash -= marketingCashCostPerSec(s, b) * dt;

  // 2) Usure de la Brand : proportionnelle au stock, donc chaque Marketing la
  //    stabilise à un niveau donné au lieu de la faire grimper sans fin.
  r.brand -= r.brand * b.brand.erosionPerSec * dt;

  // 3) Acquisition de clients, les trois moteurs ensemble : on accumule la fraction puis on
  //    crée des clients ENTIERS. Chaque nouveau client tire son nombre de versements.
  const { sales, marketing, engineering } = growth(s, b);
  s.clientAccrual += (sales + marketing + engineering) * dt;
  const diverted = divertedShare(s, b);
  while (s.clientAccrual >= 1) {
    s.clientAccrual -= 1;
    const { minPayments, maxPayments } = b.clientLifecycle;
    const span = maxPayments - minPayments + 1;
    const payments = minPayments + Math.floor(Math.random() * span);
    const signed = Math.random() < diverted ? s.divertedClients : s.clients;
    signed.push(createClient(s.nextClientId++, payments));
  }

  // 4) Versements périodiques : toutes les billingCycleSec, chaque client paie
  //    son prix (paliers du MVP compris), son compteur décroît, et il churn quand il atteint 0.
  //    Les investisseurs et la banque se servent au passage.
  if (!down) s.billingTimerSec += dt;
  while (s.billingTimerSec >= b.revenue.billingCycleSec) {
    s.billingTimerSec -= b.revenue.billingCycleSec;
    r.cash += nextPayment(s, b);
    if (s.loan) {
      s.loan.due -= loanInstalment(s, b);
      if (s.loan.due <= 0) s.loan = null;
    }
    for (const c of s.clients) c.paymentsRemaining -= 1;
    s.clients = s.clients.filter((c) => c.paymentsRemaining > 0);
  }

  // 5) Salaires (pulsés toutes les payroll.cycleSec, comme les versements clients).
  s.payrollTimerSec += dt;
  while (s.payrollTimerSec >= b.payroll.cycleSec) {
    s.payrollTimerSec -= b.payroll.cycleSec;
    const salaries = s.employees.reduce((sum, e) => sum + e.salaryPerSec, 0);
    r.cash -= salaries * b.payroll.cycleSec;
  }

  // 6) Charges des étages et avocats. Aménagements : fonctionnement et travaux. Puis humeur et départs.
  r.cash -= (chargesPerSec(s, b) + amenityCashCostPerSec(s, b) + legalFeesPerSec(s, b)) * dt;
  for (const a of s.amenities) a.buildSecondsRemaining = Math.max(0, a.buildSecondsRemaining - dt);
  updateTeam(s, dt, b);
  s.promotionSec = Math.max(0, s.promotionSec - dt * strengthOf(s, 'hr', b));
  s.strikeInSec = Math.max(0, s.strikeInSec - dt);
  fillVacancies(s, b);
  advanceHirings(s, dt, b);
  for (const key of Object.keys(s.effects) as LastingEffect[]) s.effects[key] = Math.max(0, s.effects[key] - dt);

  // 7) Timer de survie.
  s.elapsedSec += dt;

  // 8) Faillite.
  if (r.cash <= 0) {
    r.cash = 0;
    s.gameOver = true;
  }
}

/** Use l'humeur des recrues, moins vite si les RH les suivent, puis tire au sort celles qui quittent l'entreprise. */
function updateTeam(s: GameState, dt: number, b: Balance): void {
  const h = b.happiness;
  const care = 1 - b.zones.hr.moodLossCut * hrCoverage(s, b);
  for (const e of recruits(s)) {
    const loss = e.assignedZoneId === null ? h.lossPerSecOnBench : h.lossPerSecWorking;
    e.happiness = Math.max(1, e.happiness - loss * care * dt);
    if (e.assignedZoneId !== null) e.experienceSec += dt;
    if (Math.random() < dt / expectedStaySec(e.profile, moodOf(e, s, b), b)) leave(s, e);
  }
}

/** Les RH lancent d'elles-mêmes le remplacement des départs, un par RH au travail, par le même profil
 *  et au prix normal. Le CEO, lui, ne recrute que sur ordre. */
function fillVacancies(s: GameState, b: Balance): void {
  if (hirings(s).filter((z) => z.vacancy !== null).length >= staffed(s, 'hr')) return;
  const canHire = (profile: EmployeeProfile) =>
    s.resources.cash >= b.profiles[profile].cashCost + b.zones.hr.cashReserve && !recruitBlocker(s, profile, b);
  const zone = s.zones.find((z) => z.vacancy !== null && z.assignedEmployeeId === null && !z.hiring && canHire(z.vacancy));
  if (zone?.vacancy) startHiring(s, zone, zone.vacancy, b);
}

/** Paie une embauche et la confie aux recruteurs (voir selectors.recruiters). */
export function startHiring(s: GameState, zone: Zone, profile: EmployeeProfile, b: Balance): void {
  const { cashCost, brandCost, hiringSec } = b.profiles[profile];
  s.resources.cash -= cashCost;
  s.resources.brand -= brandCost;
  zone.hiring = { profile, secondsRemaining: hiringSec, totalSec: hiringSec };
}

/** Chaque recruteur avance un recrutement ; s'il en manque un, le dernier attend. */
function advanceHirings(s: GameState, dt: number, b: Balance): void {
  const active = hirings(s);
  if (active.length === 0) return;
  const speeds = recruiters(s, b);
  active.forEach((zone, i) => {
    const hiring = zone.hiring!;
    hiring.secondsRemaining -= dt * (speeds[i] ?? 0);
    if (hiring.secondsRemaining > 0) return;
    zone.hiring = null;
    sit(hire(s, hiring.profile, b), zone, b);
  });
}

/** Installe un employé à un bureau : il n'y a plus personne à y remplacer. */
export function sit(e: Employee, zone: Zone, b: Balance): void {
  e.assignedZoneId = zone.id;
  zone.assignedEmployeeId = e.id;
  zone.vacancy = null;
  learn(e, zone, b);
}

/** Le métier est celui du bureau : on se forme si on en faisait un autre. */
export function learn(e: Employee, zone: Zone, b: Balance): void {
  e.role ??= zone.type;
  zone.trainingSec = e.role === zone.type ? 0 : b.roleChange.trainingSec;
}

/** La formation avance ; à la fin, l'employé a changé de métier. */
function train(s: GameState, zone: Zone, dt: number): void {
  if (zone.trainingSec === 0) return;
  zone.trainingSec = Math.max(0, zone.trainingSec - dt);
  const e = zone.trainingSec > 0 ? undefined : s.employees.find((x) => x.id === zone.assignedEmployeeId);
  if (e) e.role = zone.type;
}

/** Libère un bureau ; une formation interrompue est à refaire. */
export function vacate(zone: Zone): void {
  zone.assignedEmployeeId = null;
  zone.trainingSec = 0;
}

/** Une recrue rejoint l'entreprise, sans bureau pour l'instant. */
export function hire(s: GameState, profile: EmployeeProfile, b: Balance): Employee {
  const { salaryPerSec, productionMultiplier } = b.profiles[profile];
  const e = createEmployee(s.nextEmployeeId++, salaryPerSec, b.happiness.start, false, productionMultiplier, profile);
  s.employees.push(e);
  return e;
}

/** Un employé quitte l'entreprise : son bureau se libère, aux RH de lui trouver un remplaçant. */
export function leave(s: GameState, e: Employee): void {
  const zone = remove(s, e);
  if (zone) zone.vacancy = e.profile === 'cofounder' ? null : e.profile;
  s.departures.push({ profile: e.profile, zoneType: zone?.type ?? null, floor: zone?.pos.floor ?? null });
}

/** Un employé est licencié : son bureau disparaît avec lui, la case est libre. */
export function dismiss(s: GameState, e: Employee): void {
  const zone = remove(s, e);
  if (zone) closeDesk(s, zone);
}

export function closeDesk(s: GameState, zone: Zone): void {
  s.zones.splice(s.zones.indexOf(zone), 1);
}

/** Retire quelqu'un des effectifs et renvoie le bureau qu'il occupait. */
function remove(s: GameState, e: Employee): Zone | undefined {
  const zone = s.zones.find((z) => z.assignedEmployeeId === e.id);
  if (zone) vacate(zone);
  s.employees.splice(s.employees.indexOf(e), 1);
  return zone;
}
