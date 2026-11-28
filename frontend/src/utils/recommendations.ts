/**
 * Rule-based actions for an AQI category and audience. The GRAP stages referred to
 * here are Delhi's Graded Response Action Plan.
 * Good and Satisfactory share one tier.
 */
import type { AqiCategory } from './aqiColors'
import type { Role } from '../types'

export type ActionRole = 'citizen' | 'school' | 'hospital' | 'commuter'

export interface Action {
  title: string
  detail: string
}

export const ACTION_ROLES: readonly { id: ActionRole; label: string }[] = [
  { id: 'citizen', label: 'Citizen' },
  { id: 'school', label: 'School' },
  { id: 'hospital', label: 'Hospital' },
  { id: 'commuter', label: 'Commuter' },
]

export function toActionRole(role: Role | undefined): ActionRole {
  return ACTION_ROLES.some((r) => r.id === role) ? (role as ActionRole) : 'citizen'
}

type Tier = 'clean' | 'moderate' | 'poor' | 'veryPoor' | 'severe'

const TIER: Record<AqiCategory, Tier> = {
  Good: 'clean',
  Satisfactory: 'clean',
  Moderate: 'moderate',
  Poor: 'poor',
  'Very Poor': 'veryPoor',
  Severe: 'severe',
}

const ACTIONS: Record<ActionRole, Record<Tier, Action[]>> = {
  citizen: {
    clean: [
      { title: 'Enjoy time outdoors', detail: 'The air is fine for walks, exercise and play.' },
      { title: 'Air out your home', detail: 'Open the windows now to flush out indoor pollutants while the outdoor air is clean.' },
      { title: 'Check before evening plans', detail: 'Winter air in Delhi often worsens after sunset. Look at the forecast before going out at night.' },
    ],
    moderate: [
      { title: 'Sensitive groups take it easy', detail: 'People with asthma or heart disease, older adults and children should cut long or intense outdoor activity.' },
      { title: 'Prefer the afternoon', detail: 'The air is usually cleanest between noon and 5 pm, so plan walks and exercise then.' },
      { title: 'Keep medicines handy', detail: 'Carry inhalers and keep regular medication within reach.' },
    ],
    poor: [
      { title: 'Shorten outdoor exercise', detail: 'Move workouts indoors, or keep them light and short and in the afternoon.' },
      { title: 'Close windows at night', detail: 'Keep windows shut from evening to mid-morning, when pollution peaks. Ventilate briefly in the afternoon.' },
      { title: 'Wear an N95 outdoors', detail: 'A well-fitted N95 or FFP2 mask helps. Cloth and surgical masks do little against PM2.5.' },
    ],
    veryPoor: [
      { title: 'Avoid outdoor exertion', detail: 'Skip outdoor exercise. At this level everyone may feel the effects, not just sensitive groups.' },
      { title: 'Run an air purifier', detail: 'Use a HEPA purifier in the room you sleep in, and keep doors and windows closed.' },
      { title: 'N95 for any time outside', detail: 'Wear a fitted N95 whenever you step out, and keep children and older adults inside as much as possible.' },
    ],
    severe: [
      { title: 'Stay indoors', detail: 'Go out only if you must. Severe air affects healthy people and seriously affects anyone with a heart or lung condition.' },
      { title: 'Seal and purify one room', detail: 'Keep one clean room with a HEPA purifier running. Avoid incense, candles and wood smoke indoors.' },
      { title: 'Watch for symptoms', detail: 'Get medical help for breathlessness, chest pain or a persistent cough, especially in children and older adults.' },
    ],
  },
  school: {
    clean: [
      { title: 'Outdoor activities as normal', detail: 'Sports, assemblies and PE can go ahead outdoors.' },
      { title: 'Ventilate classrooms', detail: 'Keep windows open during lessons so the rooms stay fresh.' },
      { title: 'Plan ahead', detail: 'Check the 72-hour outlook before you schedule outdoor events this week.' },
    ],
    moderate: [
      { title: 'Watch sensitive students', detail: 'Let children with asthma or allergies opt out of strenuous outdoor PE.' },
      { title: 'Move PE to midday', detail: 'Schedule outdoor activity from late morning into the afternoon, when the air is cleanest.' },
      { title: 'Check inhaler plans', detail: 'Make sure staff know which students carry inhalers and where spares are kept.' },
    ],
    poor: [
      { title: 'Cut strenuous outdoor sport', detail: 'Move PE and practice to indoor halls, or keep it light and short.' },
      { title: 'Hold assemblies indoors', detail: 'Avoid gathering students outside in the early morning, when levels peak.' },
      { title: 'Keep windows closed early', detail: 'Ventilate classrooms only in the afternoon, and run purifiers if you have them.' },
    ],
    veryPoor: [
      { title: 'No outdoor activity', detail: 'Cancel outdoor PE, sports and assemblies, and keep breaks indoors.' },
      { title: 'Inform parents', detail: 'Advise masks for the commute, and keeping sensitive children at home if they are unwell.' },
      { title: 'Prepare for closures', detail: 'GRAP Stage III can move younger classes to hybrid or online. Have remote lessons ready.' },
    ],
    severe: [
      { title: 'Switch to online classes', detail: 'Under GRAP Stage IV, move classes online where directed rather than bringing students in.' },
      { title: 'Cancel all outdoor events', detail: 'Postpone sports days, trips and outdoor gatherings.' },
      { title: 'Protect staff on site', detail: 'Staff who must attend should work in closed rooms with purifiers and wear N95s while travelling.' },
    ],
  },
  hospital: {
    clean: [
      { title: 'Normal operations', detail: 'No pollution-related rise in patients is expected.' },
      { title: 'Restock respiratory supplies', detail: 'Use the quiet period to check nebulisers, oxygen and inhaler stock.' },
      { title: 'Review the outlook', detail: 'Watch the 72-hour forecast for Poor or worse days ahead.' },
    ],
    moderate: [
      { title: 'Alert respiratory clinics', detail: 'Expect a small rise in asthma and COPD visits among sensitive patients.' },
      { title: 'Advise discharged patients', detail: 'Remind cardiac and respiratory patients to limit exertion and carry their medication.' },
      { title: 'Check filtration', detail: 'Confirm that HVAC filters in wards and waiting areas are clean.' },
    ],
    poor: [
      { title: 'Expect more respiratory cases', detail: 'Add triage capacity in emergency for asthma, COPD and bronchitis cases.' },
      { title: 'Counsel outpatients', detail: 'Give patients advice on masks, indoor air and sticking to their medication.' },
      { title: 'Keep outdoor air out', detail: 'Keep doors closed and run purifiers in paediatric and ICU areas.' },
    ],
    veryPoor: [
      { title: 'Activate surge staffing', detail: 'Put extra emergency and pulmonology staff on call, especially overnight and early morning.' },
      { title: 'Secure oxygen and nebulisation', detail: 'Check oxygen reserves and nebuliser availability ahead of a rise in admissions.' },
      { title: 'Shield vulnerable patients', detail: 'Keep newborn, elderly and cardiac patients in filtered areas.' },
    ],
    severe: [
      { title: 'Declare a high alert', detail: 'Run the air-pollution emergency plan, with dedicated respiratory beds and fast-track triage.' },
      { title: 'Postpone non-urgent procedures', detail: 'Free up capacity for acute respiratory and cardiac cases.' },
      { title: 'Protect staff', detail: 'Give N95s to staff who work near entrances, in ambulances or outdoors.' },
    ],
  },
  commuter: {
    clean: [
      { title: 'Walk or cycle', detail: 'A good day for active travel.' },
      { title: 'Windows down is fine', detail: 'No need to recirculate cabin air.' },
      { title: 'Check before you head home', detail: 'Evening air can change quickly. Look at the forecast for your trip back.' },
    ],
    moderate: [
      { title: 'Pick quieter routes', detail: 'If you walk or cycle, use side roads and parks away from heavy traffic.' },
      { title: 'Avoid peak hours if sensitive', detail: 'Early morning and late evening carry the most pollution.' },
      { title: 'Recirculate in traffic', detail: 'In cars and cabs, switch to recirculation in congested stretches.' },
    ],
    poor: [
      { title: 'N95 on foot or two-wheeler', detail: 'A fitted N95 or FFP2 cuts your exposure on open roads and at bus stops.' },
      { title: 'Take the Metro', detail: 'Enclosed, air-conditioned transport means less exposure than open roads.' },
      { title: 'Keep car windows up', detail: 'Use recirculation mode and keep the cabin filter clean.' },
    ],
    veryPoor: [
      { title: 'Skip walking and cycling commutes', detail: 'Switch to the Metro, a bus or a car pool, and avoid cycling on main roads.' },
      { title: 'Shift travel to the afternoon', detail: 'If you can, avoid travelling before 10 am and after 8 pm, when levels peak.' },
      { title: 'Work from home if you can', detail: 'Fewer trips protect you and cut traffic emissions.' },
    ],
    severe: [
      { title: 'Avoid non-essential travel', detail: 'Stay off the roads where you can. GRAP Stage IV may restrict some vehicles.' },
      { title: 'N95 for any time outside', detail: 'Wear a fitted mask even for short walks to the Metro or a car park.' },
      { title: 'Keep cabin air clean', detail: 'Windows up, recirculation on, and no idling in traffic.' },
    ],
  },
}

export function getActions(category: AqiCategory, role: ActionRole): Action[] {
  return ACTIONS[role][TIER[category]]
}
