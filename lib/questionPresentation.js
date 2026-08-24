const TOPIC_RULES = [
  { key: 'utilities', label: 'Utilities', pattern: /utilit|heat|hot water|electric|gas/i },
  { key: 'broker_fee', label: 'Broker fee', pattern: /broker|realtor fee/i },
  { key: 'dishwasher', label: 'Dishwasher', pattern: /dishwasher/i, field: 'dishwasher' },
  { key: 'air_conditioning', label: 'Air conditioning', pattern: /air conditioning|\ba\/?c\b/i, field: 'air_conditioning' },
  { key: 'laundry', label: 'Laundry', pattern: /laundry/i, field: 'laundry' },
  { key: 'secure_entry', label: 'Secure entry', pattern: /doorman|secure|controlled entry/i, field: 'secure_entry' },
  { key: 'outdoor_space', label: 'Outdoor space', pattern: /outdoor space|balcony|patio|terrace/i, field: 'outdoor_space' },
  { key: 'natural_light', label: 'Natural light', pattern: /natural light|daylight|big windows/i, field: 'natural_light' },
  { key: 'building_gym', label: 'Building gym', pattern: /gym|fitness room/i, field: 'building_gym' },
  { key: 'storage', label: 'Storage', pattern: /storage/i, field: 'storage' },
  { key: 'home_office_space', label: 'Home office space', pattern: /home.office|office space/i, field: 'home_office_space' },
  { key: 'noise', label: 'Noise inside', pattern: /noise|noisy|quiet/i, field: 'quiet_enough' },
  { key: 'below_grade', label: 'Floor level', pattern: /below.grade|basement|ground.floor/i, field: 'below_grade' },
  { key: 'transit_access', label: 'Transit access', pattern: /walk.*transit|transit.*walk|subway.*walk/i, field: 'transit_access' },
  { key: 'cell_reception', label: 'Cell reception', pattern: /cell reception|cell service|phone signal/i, field: 'cell_reception' },
  { key: 'reliable_internet', label: 'Internet', pattern: /high.speed internet|internet provider|wired internet/i, field: 'reliable_internet' },
  { key: 'pet_policy', label: 'Pet policy', pattern: /\b(?:pet|pets|dog|dogs|cat|cats)\b/i },
  { key: 'security_deposit', label: 'Move-in costs', pattern: /security deposit|deposit amount|deposit.*refund/i },
  { key: 'application_fee', label: 'Application fee', pattern: /application fees?/i },
  { key: 'move_in_costs', label: 'Move-in costs', pattern: /upfront|move-in|first month|lease.signing cost/i },
  { key: 'lease_terms', label: 'Lease terms', pattern: /lease|renewal/i },
  { key: 'parking', label: 'Parking', pattern: /parking/i },
  { key: 'elevator', label: 'Elevator', pattern: /elevator|walk-up/i, field: 'elevator' },
  { key: 'apartment_size', label: 'Apartment size', pattern: /square feet|sq\.?\s*ft|apartment size/i },
  { key: 'layout', label: 'Layout', pattern: /bedroom|bathroom|\bbeds?\b|\bbaths?\b/i },
  { key: 'availability', label: 'Availability', pattern: /available date|move-in date/i },
];

export function questionTopic(text) {
  return TOPIC_RULES.find((rule) => rule.pattern.test(String(text ?? ''))) ?? { key: 'listing_detail', label: 'Listing detail' };
}

export function questionTitle(text) {
  return questionTopic(text).label;
}

export function isMoveInQuestion(text) {
  return ['security_deposit', 'application_fee', 'broker_fee', 'move_in_costs'].includes(questionTopic(text).key);
}

export function structuredAnswerConfig(text) {
  const value = String(text ?? '');
  const topic = questionTopic(value);
  if (!topic.field) return null;
  if (/how much|\bcost\b|\bprice\b|\bfee\b|per load|what type|which type|\bprovider\b|\bconditions?\b|\brestrictions?\b/i.test(value)) return null;
  if (topic.field === 'laundry') {
    return {
      field: 'laundry',
      options: [
        { label: 'In-unit', value: 'in_unit' },
        { label: 'Shared', value: 'shared' },
        { label: 'None', value: 'none' },
      ],
    };
  }
  if (topic.field === 'quiet_enough') {
    return {
      field: 'quiet_enough',
      options: [
        { label: 'Quiet enough', value: true },
        { label: 'Noise is noticeable', value: false },
      ],
    };
  }
  return {
    field: topic.field,
    options: [
      { label: 'Yes', value: true },
      { label: 'No', value: false },
    ],
  };
}
