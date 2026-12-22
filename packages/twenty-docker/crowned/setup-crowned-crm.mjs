#!/usr/bin/env node
// Crowned CRM data model: run once per workspace (one workspace per client).
// Usage: CRM_URL=https://crm.example.com CRM_API_KEY=xxx node setup-crowned-crm.mjs
// Safe to re-run: existing objects and fields are left alone.

const CRM_URL = (process.env.CRM_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
);
const CRM_API_KEY = process.env.CRM_API_KEY;

if (!CRM_API_KEY) {
  console.error(
    'Falta CRM_API_KEY (Ajustes > APIs y Webhooks > crear API key).',
  );
  process.exit(1);
}

const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const sendMetadataRequest = async (query, variables) => {
  const response = await fetch(`${CRM_URL}/metadata`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${CRM_API_KEY}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();

  if (body.errors?.length) {
    const details = body.errors.flatMap((error) =>
      Object.values(error.extensions?.errors ?? {})
        .flat()
        .flatMap((failure) => failure.errors ?? [])
        .map((failure) => failure.message),
    );

    throw new Error(
      [...body.errors.map((error) => error.message), ...details].join('; '),
    );
  }

  return body.data;
};

// Schema changes are applied in the background; the API refuses new ones until they finish
const metadata = async (query, variables = {}) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await sendMetadataRequest(query, variables);
    } catch (error) {
      if (!/still running/i.test(error.message) || attempt >= 60) {
        throw error;
      }
      await sleep(2000);
    }
  }
};

const loadObjects = async () => {
  const data = await metadata(`{
    objects(paging: { first: 1000 }) {
      edges { node { id nameSingular fieldsList { id name options } } }
    }
  }`);

  return new Map(
    data.objects.edges.map(({ node }) => [node.nameSingular, node]),
  );
};

const option = (value, label, color, position) => ({
  value,
  label,
  color,
  position,
});

const selectOptions = (entries) =>
  entries.map(([value, label, color], position) =>
    option(value, label, color, position),
  );

const LEAD_STATUS = selectOptions([
  ['NEW', 'Nuevo', 'gray'],
  ['CONTACTED', 'Contactado', 'gray'],
  ['QUALIFIED', 'Calificado', 'gray'],
  ['CALL_BOOKED', 'Llamada agendada', 'gray'],
  ['CLIENT', 'Cliente', 'gray'],
  ['LOST', 'Perdido', 'gray'],
]);

const LEAD_SOURCE = selectOptions([
  ['INSTAGRAM', 'Instagram', 'gray'],
  ['WEBINAR', 'Webinar', 'gray'],
  ['ADS', 'Anuncios', 'gray'],
  ['REFERRAL', 'Referido', 'gray'],
  ['ORGANIC', 'Orgánico', 'gray'],
  ['OTHER', 'Otro', 'gray'],
]);

const PAYMENT_METHOD = selectOptions([
  ['STRIPE', 'Stripe', 'gray'],
  ['PAYPAL', 'PayPal', 'gray'],
  ['TRANSFER', 'Transferencia', 'gray'],
  ['CASH', 'Efectivo', 'gray'],
  ['OTHER', 'Otro', 'gray'],
]);

const PAYMENT_STATUS = selectOptions([
  ['PAID', 'Pagado', 'gray'],
  ['PENDING', 'Pendiente', 'gray'],
  ['REFUNDED', 'Reembolsado', 'gray'],
]);

const ATTENDANCE = selectOptions([
  ['REGISTERED', 'Registrado', 'gray'],
  ['ATTENDED', 'Asistió', 'gray'],
  ['NO_SHOW', 'No asistió', 'gray'],
  ['REPLAY', 'Vio la repetición', 'gray'],
]);

const CUSTOM_OBJECTS = [
  {
    nameSingular: 'webinar',
    namePlural: 'webinars',
    labelSingular: 'Webinar',
    labelPlural: 'Webinars',
    icon: 'IconPresentation',
    description: 'Cada webinar o clase en vivo',
  },
  {
    nameSingular: 'webinarRegistrant',
    namePlural: 'webinarRegistrants',
    labelSingular: 'Registrado al webinar',
    labelPlural: 'Registrados al webinar',
    icon: 'IconUserPlus',
    description: 'Una persona registrada a un webinar',
  },
  {
    nameSingular: 'payment',
    namePlural: 'payments',
    labelSingular: 'Pago',
    labelPlural: 'Pagos (cash collected)',
    icon: 'IconCash',
    description: 'Dinero cobrado de verdad',
  },
];

// [objectNameSingular, field]
const CUSTOM_FIELDS = [
  [
    'person',
    {
      name: 'leadStatus',
      label: 'Estado del lead',
      type: 'SELECT',
      icon: 'IconProgressCheck',
      options: LEAD_STATUS,
      defaultValue: "'NEW'",
    },
  ],
  [
    'person',
    {
      name: 'leadSource',
      label: 'Fuente',
      type: 'SELECT',
      icon: 'IconTarget',
      options: LEAD_SOURCE,
    },
  ],
  [
    'person',
    {
      name: 'instagram',
      label: 'Instagram',
      type: 'LINKS',
      icon: 'IconBrandInstagram',
    },
  ],
  [
    'person',
    {
      name: 'utmCampaign',
      label: 'Campaña (UTM)',
      type: 'TEXT',
      icon: 'IconSpeakerphone',
    },
  ],

  [
    'webinar',
    {
      name: 'startsAt',
      label: 'Fecha y hora',
      type: 'DATE_TIME',
      icon: 'IconCalendarEvent',
    },
  ],
  [
    'webinar',
    { name: 'webinarLink', label: 'Link', type: 'LINKS', icon: 'IconLink' },
  ],

  [
    'webinarRegistrant',
    { name: 'email', label: 'Email', type: 'EMAILS', icon: 'IconMail' },
  ],
  [
    'webinarRegistrant',
    { name: 'phone', label: 'Teléfono', type: 'PHONES', icon: 'IconPhone' },
  ],
  [
    'webinarRegistrant',
    {
      name: 'attendance',
      label: 'Asistencia',
      type: 'SELECT',
      icon: 'IconChecklist',
      options: ATTENDANCE,
      defaultValue: "'REGISTERED'",
    },
  ],
  [
    'webinarRegistrant',
    {
      name: 'source',
      label: 'Fuente',
      type: 'SELECT',
      icon: 'IconTarget',
      options: LEAD_SOURCE,
    },
  ],
  [
    'webinarRegistrant',
    {
      name: 'registeredAt',
      label: 'Registrado el',
      type: 'DATE_TIME',
      icon: 'IconClock',
    },
  ],

  [
    'payment',
    {
      name: 'amount',
      label: 'Monto',
      type: 'CURRENCY',
      icon: 'IconCurrencyDollar',
    },
  ],
  [
    'payment',
    {
      name: 'paidAt',
      label: 'Fecha de pago',
      type: 'DATE_TIME',
      icon: 'IconCalendarDollar',
    },
  ],
  [
    'payment',
    {
      name: 'method',
      label: 'Método',
      type: 'SELECT',
      icon: 'IconCreditCard',
      options: PAYMENT_METHOD,
    },
  ],
  [
    'payment',
    {
      name: 'status',
      label: 'Estado',
      type: 'SELECT',
      icon: 'IconCircleCheck',
      options: PAYMENT_STATUS,
      defaultValue: "'PAID'",
    },
  ],
];

// [sourceObject, fieldName, label, targetObject, targetFieldLabel, icon]
const RELATIONS = [
  [
    'webinarRegistrant',
    'webinar',
    'Webinar',
    'webinar',
    'Registrados',
    'IconPresentation',
  ],
  [
    'webinarRegistrant',
    'person',
    'Lead',
    'person',
    'Registros a webinars',
    'IconUser',
  ],
  ['payment', 'person', 'Cliente', 'person', 'Pagos', 'IconUser'],
  [
    'payment',
    'opportunity',
    'Venta',
    'opportunity',
    'Pagos',
    'IconTargetArrow',
  ],
];

// Twenty's built-in stages can be relabeled but not removed, so they keep their values
const PIPELINE_STAGE_LABELS = {
  NEW: ['Nuevo lead', 'gray'],
  SCREENING: ['Llamada agendada', 'gray'],
  MEETING: ['Llamada hecha', 'gray'],
  PROPOSAL: ['Oferta enviada', 'gray'],
  CUSTOMER: ['Ganado', 'gray'],
};

const LOST_STAGE = { value: 'LOST', label: 'Perdido', color: 'gray' };

const createObject = (object) =>
  metadata(
    `mutation ($input: CreateOneObjectInput!) { createOneObject(input: $input) { id } }`,
    { input: { object } },
  );

const createField = (field) =>
  metadata(
    `mutation ($input: CreateOneFieldMetadataInput!) { createOneField(input: $input) { id } }`,
    { input: { field } },
  );

const updateField = (id, update) =>
  metadata(
    `mutation ($input: UpdateOneFieldMetadataInput!) { updateOneField(input: $input) { id } }`,
    { input: { id, update } },
  );

const run = async () => {
  let objects = await loadObjects();

  for (const object of CUSTOM_OBJECTS) {
    if (objects.has(object.nameSingular)) {
      console.log(`= objeto ${object.labelPlural} ya existe`);
      continue;
    }
    await createObject(object);
    console.log(`+ objeto ${object.labelPlural}`);
  }

  objects = await loadObjects();

  const hasField = (objectName, fieldName) =>
    objects
      .get(objectName)
      .fieldsList.some((field) => field.name === fieldName);

  for (const [objectName, field] of CUSTOM_FIELDS) {
    if (hasField(objectName, field.name)) {
      console.log(`= ${objectName}.${field.name} ya existe`);
      continue;
    }
    await createField({
      ...field,
      objectMetadataId: objects.get(objectName).id,
    });
    console.log(`+ ${objectName}.${field.name}`);
  }

  for (const [
    sourceName,
    fieldName,
    label,
    targetName,
    targetFieldLabel,
    icon,
  ] of RELATIONS) {
    if (hasField(sourceName, fieldName)) {
      console.log(`= ${sourceName}.${fieldName} ya existe`);
      continue;
    }
    await createField({
      objectMetadataId: objects.get(sourceName).id,
      name: fieldName,
      label,
      icon,
      type: 'RELATION',
      relationCreationPayload: {
        type: 'MANY_TO_ONE',
        targetObjectMetadataId: objects.get(targetName).id,
        targetFieldLabel,
        targetFieldIcon: 'IconListDetails',
      },
    });
    console.log(`+ ${sourceName}.${fieldName} -> ${targetName}`);
  }

  const stageField = objects
    .get('opportunity')
    .fieldsList.find((field) => field.name === 'stage');

  if (stageField) {
    const relabeled = stageField.options.map((stage) => {
      const [label, color] = PIPELINE_STAGE_LABELS[stage.value] ?? [
        stage.label,
        stage.color,
      ];

      return { ...stage, label, color };
    });
    const hasLostStage = relabeled.some(
      (stage) => stage.value === LOST_STAGE.value,
    );
    const options = hasLostStage
      ? relabeled
      : [...relabeled, { ...LOST_STAGE, position: relabeled.length }];

    try {
      await updateField(stageField.id, { options });
      console.log('+ etapas del pipeline de ventas');
    } catch (error) {
      console.warn(
        `! No pude cambiar las etapas del pipeline (${error.message}). Cámbialas a mano en Ajustes > Modelo de datos > Oportunidades > Etapa.`,
      );
    }
  }

  console.log('\nListo. Recarga el CRM para ver los cambios.');
};

run().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exit(1);
});
