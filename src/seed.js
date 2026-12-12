require('dotenv').config();
const bcrypt = require('bcryptjs'), db = require('./db');
const img = id => `https://images.unsplash.com/photo-${id}?w=800&q=80`;
const typeOf = n => /ring/i.test(n) ? 'ring' : /earring|jhumka|stud/i.test(n) ? 'earrings' : /kada|bracelet|cuff|anklet/i.test(n) ? 'bracelet' : 'necklace';
const data = {
  gold: [['Temple Lakshmi Necklace', 184500, '22K', '1617038220319-276d3cfab638'], ['Twisted Gold Kada', 96200, '22K', '1611591437281-460bfbe1220a'], ['Jhumka Drop Earrings', 42800, '22K', '1630019852942-f89202989a59'], ['Classic Gold Chain', 61500, '22K', '1599643478518-a784e5dc4c8f']],
  silver: [['Oxidised Tribal Choker', 6400, '925', '1611085583191-a3b181a88401'], ['Silver Anklet Pair', 3900, '925', '1535632066927-ab7c9ab60908'], ['Minimal Silver Ring', 2200, '925', '1605100804763-247f67b3557e'], ['Silver Cuff Bracelet', 5600, '925', '1573408301185-9146fe634ad0']],
  diamond: [['Solitaire Engagement Ring', 128000, 'VVS1', '1603561591411-07134e71a2a9'], ['Diamond Tennis Bracelet', 215000, 'VS1', '1602751584552-8ba73aad10e1'], ['Halo Diamond Studs', 74500, 'VVS2', '1588444837495-c6cfeb53f32d'], ['Diamond Pendant', 58900, 'VS2', '1599643477877-530eb83abc8e']]
};
(async () => {
  await db.voucher.deleteMany(); await db.orderItem.deleteMany(); await db.order.deleteMany(); await db.cartItem.deleteMany(); await db.wishlistItem.deleteMany();
  await db.product.deleteMany(); await db.category.deleteMany(); await db.user.deleteMany();
  const pw = await bcrypt.hash('Test@123', 10);
  await db.user.createMany({ data: [{ name: 'Admin', email: 'admin@jewells.com', password: pw, role: 'admin' }, { name: 'Test Customer', email: 'customer@jewells.com', password: pw }] });
  const cust = await db.user.findUnique({ where: { email: 'customer@jewells.com' } });
  await db.voucher.createMany({ data: [{ code: 'WELCOME-JEWELLS', percent: 10, minTotal: 5000, userId: cust.id }, { code: 'FESTIVE5', percent: 5, minTotal: 10000 }] });
  for (const [slug, list] of Object.entries(data)) {
    const cat = await db.category.create({ data: { slug, name: slug[0].toUpperCase() + slug.slice(1) } });
    for (const [i, [name, price, purity, id]] of list.entries())
      await db.product.create({ data: { name, price, purity, type: typeOf(name), categoryId: cat.id, featured: i < 2, weight: slug === 'diamond' ? '0.5 ct' : `${8 + i * 6} g`,
        description: `Hand-finished ${name.toLowerCase()} in ${purity} ${slug}. Certified, hallmarked and gift boxed.`,
        images: { create: [{ url: img(id), sort: 0 }, { url: img(id) + '&crop=entropy&h=1000', sort: 1 }] } } });
  }
  console.log('Seeded: admin@jewells.com / customer@jewells.com (password Test@123)'); process.exit();
})();
