import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { seedOrganizationData } from './seedHelper.js';
import { UserModel } from '../modules/auth/User.model.js';
import { MembershipModel } from '../modules/organizations/Membership.model.js';

async function main() {
  await connectDatabase();

  const user = await UserModel.findOne({ email: 'deepu@gmail.com' });
  if (!user) {
    console.error('User deepu@gmail.com not found!');
    await disconnectDatabase();
    return;
  }

  const membership = await MembershipModel.findOne({ userId: user._id });
  if (!membership) {
    console.error('Membership for user not found!');
    await disconnectDatabase();
    return;
  }

  console.log(`Seeding demo kitchen data for user ${user.name} (${user.email}), org: ${membership.organizationId}...`);
  const res = await seedOrganizationData(membership.organizationId, user._id);
  console.log('Seeding result:', res);

  await disconnectDatabase();
}

main().catch(console.error);
