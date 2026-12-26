import { connectDB } from '../config/db.js';
import { Business, User } from '../models/index.js';
import { ROLES } from '../config/permissions.js';
import { logger } from './logger.js';

const seed = async () => {
  try {
    await connectDB();

    const superAdminEmail = 'superadmin@inmy.shop';
    let superAdmin = await User.findOne({ email: superAdminEmail });
    if (!superAdmin) {
      superAdmin = await User.create({
        name: 'INMY Super Admin',
        email: superAdminEmail,
        passwordHash: 'SuperAdmin@123',
        role: ROLES.SUPER_ADMIN,
      });
      logger.info('Created Super Admin', { email: superAdminEmail });
    }

    const demoSlug = 'inmy-demo-store';
    let business = await Business.findOne({ slug: demoSlug });
    if (!business) {
      business = await Business.create({
        name: 'INMY Demo Store',
        slug: demoSlug,
        description: 'Default demo business for INMY Shopping Platform',
        email: 'store@inmy.shop',
        phone: '+919999999999',
      });
      logger.info('Created Demo Business', { name: business.name });
    }

    const ownerEmail = 'owner@inmy.shop';
    let owner = await User.findOne({ email: ownerEmail });
    if (!owner) {
      owner = await User.create({
        businessId: business._id,
        name: 'Demo Store Owner',
        email: ownerEmail,
        phone: '+919999999999',
        passwordHash: 'Owner@1234',
        role: ROLES.BUSINESS_OWNER,
      });
      business.ownerId = owner._id;
      await business.save();
      logger.info('Created Demo Business Owner', { email: ownerEmail });
    }

    logger.info('Seed completed successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Seed failed', { message: error.message });
    process.exit(1);
  }
};

seed();
