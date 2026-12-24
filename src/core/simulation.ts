import type { Balance } from '../config/balance';
import { createClient } from './client';
import { createEmployee, type Employee } from './employee';
import type { GameState, LastingEffect } from './gamestate';
import {
  amenityCashCostPerSec,
  brandSalesMultiplier,
  chargesPerSec,
  divertedShare,
  effectiveRevenuePerPayment,
  expectedStaySec,
  hrCoverage,
  hrOutput,
  legalFeesPerSec,
  moodOf,
  poleOutput,
  recruitBlocker,
  recruits,
  salesDrag,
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
  let clientAccrualThisTick = 0;
  const down = s.effects.outage > 0; // panne : ni ventes, ni versements
  const demand = (s.effects.boom > 0 ? 1 + b.incidents.boom.salesBonus : 1) * (1 - salesDrag(s, b));

  // 1) Construction des zones en cours, puis production.
  for (const zone of s.zones) {
    if (zone.buildSecondsRemaining > 0) {
      zone.buildSecondsRemaining = Math.max(0, zone.buildSecondsRemaining - dt);
      continue; // zone pas encore opérationnelle
    }
    if (zone.assignedEmployeeId === null) continue;

    const emp = s.employees.find((e) => e.id === zone.assignedEmployeeId);
    const prodMult = (emp?.productionMultiplier ?? 1) * poleOutput(s, zone.type, zone.pos.floor, b);

    switch (zone.type) {
      case 'engineering': {
        r.tech += b.zones.engineering.techPerSec * prodMult * dt;
        break;
      }
      case 'marketing': {
        r.cash -= b.zones.marketing.cashCostPerSec * dt;
        if (s.effects.smear > 0) break; // les faux avis couvrent les campagnes
        r.brand = Math.min(b.brand.max, r.brand + b.zones.marketing.brandPerSec * prodMult * dt);
        break;
      }
      case 'sales': {
        // Sales n'acquiert des clients qu'après le lancement du MVP.
        if (!s.flags.mvpLaunched || down) break;
        clientAccrualThisTick +=
          b.zones.sales.baseClientsPerSec * prodMult * brandSalesMultiplier(s, b) * demand * dt;
        break;
      }
    }
  }

  // 2) Usure de la Brand : proportionnelle au stock, donc chaque Marketing la
  //    stabilise à un niveau donné au lieu de la faire grimper sans fin.
  r.brand -= r.brand * b.brand.erosionPerSec * dt;

  // 3) Acquisition de clients : on accumule la fraction puis on crée des
  //    clients ENTIERS. Chaque nouveau client tire son nombre de versements.
  s.clientAccrual += clientAccrualThisTick;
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
  //    cashPerPayment, son compteur décroît, et il churn quand il atteint 0.
  if (!down) s.billingTimerSec += dt;
  while (s.billingTimerSec >= b.revenue.billingCycleSec) {
    s.billingTimerSec -= b.revenue.billingCycleSec;
    // Le montant intègre les bonus cumulés des paliers d'amélioration MVP.
    const cashPerPayment = effectiveRevenuePerPayment(s, b);
    for (const c of s.clients) {
      r.cash += cashPerPayment;
      c.paymentsRemaining -= 1;
    }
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
  fillVacancies(s, dt, b);
  for (const key of Object.keys(s.effects) as LastingEffect[]) s.effects[key] = Math.max(0, s.effects[key] - dt);

  // 7) Timer de survie.
  s.elapsedSec += dt;

  // 8) Faillite.
  if (r.cash <= 0) {
    r.cash = 0;
    s.gameOver = true;
    s.gameOverReason = 'Faillite';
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

/** Les RH remplacent les départs un par un, par le même profil et au prix normal. */
function fillVacancies(s: GameState, dt: number, b: Balance): void {
  const { hiringSec, cashReserve } = b.zones.hr;
  const output = hrOutput(s, b);
  s.promotionSec = Math.max(0, s.promotionSec - dt * output);
  const canHire = (profile: EmployeeProfile) =>
    s.resources.cash >= b.profiles[profile].cashCost + cashReserve && !recruitBlocker(s, profile, b);
  const zone = output > 0 ? s.zones.find((z) => z.vacancy !== null && canHire(z.vacancy)) : undefined;
  s.hiringSec = zone ? s.hiringSec + dt * output : 0;
  if (!zone?.vacancy || s.hiringSec < hiringSec) return;
  s.hiringSec = 0;
  recruitAt(s, zone, zone.vacancy, b);
}

/** Paie l'embauche d'une recrue et l'installe à un poste vide. */
export function recruitAt(s: GameState, zone: Zone, profile: EmployeeProfile, b: Balance): void {
  const { cashCost, brandCost } = b.profiles[profile];
  s.resources.cash -= cashCost;
  s.resources.brand -= brandCost;
  sit(hire(s, profile, b), zone);
}

/** Installe un employé à un poste : il n'y a plus personne à y remplacer. */
export function sit(e: Employee, zone: Zone): void {
  e.assignedZoneId = zone.id;
  zone.assignedEmployeeId = e.id;
  zone.vacancy = null;
}

/** Une recrue rejoint l'entreprise, sans poste pour l'instant. */
export function hire(s: GameState, profile: EmployeeProfile, b: Balance): Employee {
  const { salaryPerSec, productionMultiplier } = b.profiles[profile];
  const e = createEmployee(s.nextEmployeeId++, salaryPerSec, b.happiness.start, false, productionMultiplier, profile);
  s.employees.push(e);
  return e;
}

/** Un employé quitte l'entreprise : son poste se libère, aux RH de lui trouver un remplaçant. */
export function leave(s: GameState, e: Employee): void {
  const zone = remove(s, e);
  if (zone) zone.vacancy = e.profile === 'cofounder' ? null : e.profile;
  s.departures.push({ profile: e.profile, zoneType: zone?.type ?? null, floor: zone?.pos.floor ?? null });
}

/** Un employé est licencié : son poste disparaît avec lui, la case est libre. */
export function dismiss(s: GameState, e: Employee): void {
  const zone = remove(s, e);
  if (zone) closeDesk(s, zone);
}

export function closeDesk(s: GameState, zone: Zone): void {
  s.zones.splice(s.zones.indexOf(zone), 1);
}

/** Retire quelqu'un des effectifs et renvoie le poste qu'il occupait. */
function remove(s: GameState, e: Employee): Zone | undefined {
  const zone = s.zones.find((z) => z.assignedEmployeeId === e.id);
  if (zone) zone.assignedEmployeeId = null;
  s.employees.splice(s.employees.indexOf(e), 1);
  return zone;
}
