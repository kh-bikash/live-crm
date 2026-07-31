import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PASSWORD = 'password123';

const USERS = [
  { email: 'admin@livecrm.test', name: 'Ava Reyes', role: 'ADMIN', title: 'Sales Operations Lead' },
  { email: 'daniel@livecrm.test', name: 'Daniel Okafor', role: 'MEMBER', title: 'Account Executive' },
  { email: 'mei@livecrm.test', name: 'Mei Tanaka', role: 'MEMBER', title: 'Account Executive' },
  { email: 'sofia@livecrm.test', name: 'Sofia Marchetti', role: 'MEMBER', title: 'Customer Success Manager' },
];

const COMPANIES = [
  { name: 'Acme Corp', domain: 'acme.com', industry: 'Manufacturing', status: 'ACTIVE', annualValue: 180000 },
  { name: 'Northwind Logistics', domain: 'northwind.io', industry: 'Logistics', status: 'PROSPECT', annualValue: 64000 },
  { name: 'Helios Energy', domain: 'helios.energy', industry: 'Energy', status: 'ACTIVE', annualValue: 240000 },
  { name: 'Vertex Analytics', domain: 'vertex.ai', industry: 'Software', status: 'PROSPECT', annualValue: 45000 },
  { name: 'Beacon Health', domain: 'beaconhealth.org', industry: 'Healthcare', status: 'CHURNED', annualValue: 0 },
];

const CONTACTS = [
  { firstName: 'Priya', lastName: 'Raman', title: 'VP Operations', email: 'priya@acme.com', phone: '+1 415 555 0142', status: 'CUSTOMER', company: 'Acme Corp' },
  { firstName: 'Tom', lastName: 'Buchanan', title: 'Procurement Manager', email: 'tom@acme.com', phone: '+1 415 555 0188', status: 'QUALIFIED', company: 'Acme Corp' },
  { firstName: 'Lena', lastName: 'Fischer', title: 'Head of Fleet', email: 'lena@northwind.io', phone: '+49 30 5550 118', status: 'LEAD', company: 'Northwind Logistics' },
  { firstName: 'Marcus', lastName: 'Dube', title: 'CTO', email: 'marcus@helios.energy', phone: '+27 21 555 0110', status: 'CUSTOMER', company: 'Helios Energy' },
  { firstName: 'Yuki', lastName: 'Sato', title: 'Data Lead', email: 'yuki@vertex.ai', phone: '+81 3 5550 2211', status: 'QUALIFIED', company: 'Vertex Analytics' },
  { firstName: 'Grace', lastName: 'Adeyemi', title: 'Director of Care', email: 'grace@beaconhealth.org', phone: '+1 312 555 0177', status: 'INACTIVE', company: 'Beacon Health' },
];

// Deliberately partial: Acme Corp and several contacts are left unassigned so a
// reviewer has something to assign live during the demo.
const ASSIGNMENTS = [
  { user: 'daniel@livecrm.test', entity: 'company:Helios Energy', role: 'OWNER' },
  { user: 'mei@livecrm.test', entity: 'company:Vertex Analytics', role: 'ACCOUNT_MANAGER' },
  { user: 'sofia@livecrm.test', entity: 'company:Beacon Health', role: 'COLLABORATOR' },
  { user: 'daniel@livecrm.test', entity: 'contact:Marcus Dube', role: 'OWNER' },
  { user: 'mei@livecrm.test', entity: 'contact:Yuki Sato', role: 'ACCOUNT_MANAGER' },
];

async function main() {
  console.log('Seeding…');

  // Wipe in FK-safe order so re-seeding is repeatable.
  await prisma.job.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.assignment.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.company.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const users = new Map();
  for (const user of USERS) {
    const created = await prisma.user.create({ data: { ...user, passwordHash } });
    users.set(created.email, created);
  }

  const admin = users.get('admin@livecrm.test');

  const companies = new Map();
  for (const company of COMPANIES) {
    const created = await prisma.company.create({
      data: { ...company, createdById: admin.id },
    });
    companies.set(created.name, created);
  }

  const contacts = new Map();
  for (const { company, ...contact } of CONTACTS) {
    const created = await prisma.contact.create({
      data: { ...contact, companyId: companies.get(company).id, createdById: admin.id },
    });
    contacts.set(`${created.firstName} ${created.lastName}`, created);
  }

  for (const { user, entity, role } of ASSIGNMENTS) {
    const [kind, name] = entity.split(/:(.+)/);
    const isCompany = kind === 'company';
    const record = isCompany ? companies.get(name) : contacts.get(name);

    await prisma.assignment.create({
      data: {
        userId: users.get(user).id,
        assignedById: admin.id,
        entityType: isCompany ? 'COMPANY' : 'CONTACT',
        role,
        ...(isCompany ? { companyId: record.id } : { contactId: record.id }),
      },
    });
  }

  // One pre-existing notification each so the list is not empty on first login.
  await prisma.notification.createMany({
    data: [
      {
        userId: users.get('daniel@livecrm.test').id,
        actorId: admin.id,
        type: 'ASSIGNMENT_CREATED',
        title: 'You have been assigned to Helios Energy',
        body: 'Ava Reyes assigned you to Helios Energy as Owner.',
        entityType: 'COMPANY',
        entityId: companies.get('Helios Energy').id,
        link: `/companies/${companies.get('Helios Energy').id}`,
      },
      {
        userId: users.get('mei@livecrm.test').id,
        actorId: admin.id,
        type: 'ASSIGNMENT_CREATED',
        title: 'You have been assigned to Vertex Analytics',
        body: 'Ava Reyes assigned you to Vertex Analytics as Account manager.',
        entityType: 'COMPANY',
        entityId: companies.get('Vertex Analytics').id,
        link: `/companies/${companies.get('Vertex Analytics').id}`,
      },
    ],
  });

  console.log(`Seeded ${USERS.length} users, ${COMPANIES.length} companies, ${CONTACTS.length} contacts, ${ASSIGNMENTS.length} assignments.`);
  console.log(`\nSign in with any of these — password: ${PASSWORD}`);
  for (const user of USERS) console.log(`  ${user.role.padEnd(6)} ${user.email}  (${user.name})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
