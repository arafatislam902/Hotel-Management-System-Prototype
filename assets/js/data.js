/* =====================================================================
   Grand Horizon HMS — Demo data & constants
   All names, numbers and companies are fictional demo data.
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- Date utilities (string based: YYYY-MM-DD) ---------- */
  const DU = {
    parse(s) { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); },
    str(dt) { return dt.toISOString().slice(0, 10); },
    add(s, n) { const d = DU.parse(s); d.setUTCDate(d.getUTCDate() + n); return DU.str(d); },
    diff(a, b) { return Math.round((DU.parse(b) - DU.parse(a)) / 86400000); },
    dow(s) { return DU.parse(s).getUTCDay(); },
    ym(s) { return s.slice(0, 7); },
    monthStart(s) { return s.slice(0, 8) + '01'; },
    daysInMonth(ym) { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); },
    addMonths(ym, n) { let [y, m] = ym.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return y + '-' + String(m).padStart(2, '0'); },
    /* "now" in Asia/Dhaka */
    nowParts() {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
      const p = {}; f.formatToParts(new Date()).forEach(x => p[x.type] = x.value);
      const hh = p.hour === '24' ? '00' : p.hour;
      return { date: `${p.year}-${p.month}-${p.day}`, time: `${hh}:${p.minute}` };
    },
    today() { return DU.nowParts().date; },
    now() { const p = DU.nowParts(); return p.date + 'T' + p.time; }
  };
  window.DU = DU;

  /* ---------- Constants ---------- */
  const C = {};
  C.ROOM_STATUSES = ['Available', 'Reserved', 'Occupied', 'Dirty', 'Cleaning', 'Maintenance', 'Out of Service'];
  C.BOOKING_STATUSES = ['Pending', 'Confirmed', 'Checked-in', 'Checked-out', 'Cancelled', 'No-show'];
  C.BED_TYPES = ['Single', 'Twin', 'Double', 'Queen', 'King', 'Extra Bed'];
  C.ROOM_TYPES = ['Sea View', 'Hill View', 'Pool View', 'Garden View', 'City View'];
  C.WINGS = ['Sea View Wing', 'Hill View Wing'];
  C.SOURCES = ['Walk-in', 'Website', 'Phone', 'Facebook', 'WhatsApp', 'Booking.com', 'Agoda', 'Travel Agent', 'Corporate', 'Other OTA'];
  C.GUEST_TYPES = ['Individual', 'Corporate', 'Group'];
  C.PAYMENT_METHODS = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Visa', 'Mastercard', 'American Express', 'Bank Transfer', 'POS Terminal', 'Online Payment Gateway'];
  C.PAYMENT_METHOD_META = {
    'Cash': { icon: 'bi-cash-stack', color: '#16a34a', digital: false },
    'bKash': { icon: 'bi-phone', color: '#e2136e', digital: true, short: 'bK' },
    'Nagad': { icon: 'bi-phone', color: '#f6921e', digital: true, short: 'N' },
    'Rocket': { icon: 'bi-phone', color: '#8c3494', digital: true, short: 'R' },
    'Visa': { icon: 'bi-credit-card', color: '#1a1f71', digital: true, short: 'VISA' },
    'Mastercard': { icon: 'bi-credit-card-2-front', color: '#eb001b', digital: true, short: 'MC' },
    'American Express': { icon: 'bi-credit-card', color: '#2e77bc', digital: true, short: 'AMEX' },
    'Bank Transfer': { icon: 'bi-bank', color: '#0b3b66', digital: true },
    'POS Terminal': { icon: 'bi-upc-scan', color: '#475569', digital: true },
    'Online Payment Gateway': { icon: 'bi-globe2', color: '#0f9e99', digital: true }
  };
  C.DEPARTMENTS = ['Management', 'Reception', 'Housekeeping', 'Restaurant', 'Accounts', 'Security', 'Maintenance'];
  C.ROLES = ['Admin', 'Manager', 'Receptionist', 'Accountant', 'Housekeeping Staff', 'Restaurant Staff'];
  C.SHIFTS = ['Morning (6:00 AM – 2:00 PM)', 'Evening (2:00 PM – 10:00 PM)', 'Night (10:00 PM – 6:00 AM)', 'General (9:00 AM – 6:00 PM)'];
  C.HK_STATUSES = ['Dirty', 'Cleaning', 'Clean', 'Inspected'];
  C.HK_CHECKLIST = ['Change bed linen', 'Replace towels', 'Clean bathroom & toilet', 'Vacuum / mop floor', 'Dust furniture & surfaces', 'Restock toiletries', 'Restock minibar', 'Empty trash bins', 'Check AC & lights', 'Check TV remote & Wi-Fi card'];
  C.MAINT_CATEGORIES = ['Electrical', 'Plumbing', 'AC / HVAC', 'Furniture', 'Electronics', 'Civil / Structural', 'IT / Network', 'Kitchen Equipment', 'Lift / Elevator', 'Other'];
  C.PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
  C.CHARGE_CATEGORIES = ['Restaurant', 'Room Service', 'Laundry', 'Minibar', 'Spa & Wellness', 'Transport', 'Extra Bed', 'Tour', 'Banquet & Events', 'Telephone', 'Damage', 'Miscellaneous'];
  C.DISCOUNT_TYPES = ['Percentage Discount', 'Fixed Amount Discount', 'Seasonal Discount', 'Early Booking Discount', 'Long Stay Discount', 'Corporate Discount', 'VIP Guest Discount', 'Coupon Code', 'Promotional Offer'];
  C.SERVICE_PRICING = ['Fixed', 'Per Person', 'Per Night', 'Per Hour', 'Quantity Based'];
  C.PERM_MODULES = ['Dashboard', 'Rooms', 'Bookings', 'Front Desk', 'Guests', 'Services', 'Restaurant', 'Housekeeping', 'Maintenance', 'Discounts', 'Payments', 'Invoices', 'Inventory', 'Purchases', 'Staff', 'Reports', 'Settings'];
  C.ORDER_STATUSES = ['Pending', 'Preparing', 'Ready', 'Served', 'Cancelled'];
  C.NATIONALITIES = ['Bangladeshi', 'Indian', 'British', 'American', 'Japanese', 'Chinese', 'Malaysian', 'German', 'Australian', 'Thai', 'South Korean', 'Canadian', 'Saudi Arabian', 'Nepali', 'Sri Lankan', 'Other'];
  C.AMENITIES = ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Electric Kettle', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Rain Shower', 'Sea View Balcony', 'Work Desk', 'Sofa Set', 'Jacuzzi', 'Kitchenette', 'Butler Service', 'Bathrobe & Slippers', 'Coffee Machine', 'Living Room', 'Dining Area', 'Connecting Door', 'Telephone', 'Iron & Board'];

  C.CATEGORIES = [
    { name: 'Standard', base: 5500, maxOcc: 2, adults: 2, children: 1, bed: 'Double', size: 280, extraPerson: 1000, extraBed: 1500, color: '#64748b', grad: 'linear-gradient(135deg,#64748b,#94a3b8)', icon: 'bi-door-closed',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Electric Kettle', 'Rain Shower', 'Telephone'], desc: 'Comfortable room with modern essentials, ideal for short business or leisure stays.' },
    { name: 'Deluxe', base: 7500, maxOcc: 3, adults: 2, children: 1, bed: 'Queen', size: 340, extraPerson: 1200, extraBed: 1800, color: '#2563eb', grad: 'linear-gradient(135deg,#1d4ed8,#60a5fa)', icon: 'bi-door-open',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Electric Kettle', 'In-room Safe', 'Hair Dryer', 'Rain Shower', 'Work Desk'], desc: 'Spacious deluxe room with premium bedding and a dedicated work desk.' },
    { name: 'Superior Deluxe', base: 9000, maxOcc: 3, adults: 2, children: 2, bed: 'King', size: 380, extraPerson: 1400, extraBed: 2000, color: '#0891b2', grad: 'linear-gradient(135deg,#0e7490,#22d3ee)', icon: 'bi-stars',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Electric Kettle', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Work Desk', 'Bathrobe & Slippers'], desc: 'Upgraded deluxe room with king bed, bathtub and partial sea view.' },
    { name: 'Executive', base: 11000, maxOcc: 3, adults: 2, children: 1, bed: 'King', size: 420, extraPerson: 1500, extraBed: 2200, color: '#0f766e', grad: 'linear-gradient(135deg,#0f766e,#14b8a6)', icon: 'bi-briefcase',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Coffee Machine', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Work Desk', 'Sofa Set', 'Bathrobe & Slippers', 'Iron & Board'], desc: 'Designed for corporate travellers with executive lounge access and work area.' },
    { name: 'Premium', base: 14500, maxOcc: 3, adults: 2, children: 1, bed: 'King', size: 480, extraPerson: 1800, extraBed: 2500, color: '#7c3aed', grad: 'linear-gradient(135deg,#6d28d9,#a78bfa)', icon: 'bi-gem',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Coffee Machine', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Rain Shower', 'Sea View Balcony', 'Sofa Set', 'Bathrobe & Slippers'], desc: 'High-floor premium room with private balcony overlooking the Bay of Bengal.' },
    { name: 'Family Room', base: 13000, maxOcc: 5, adults: 4, children: 2, bed: 'King', size: 520, extraPerson: 1500, extraBed: 2000, color: '#ea7a12', grad: 'linear-gradient(135deg,#c2410c,#fb923c)', icon: 'bi-people',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Electric Kettle', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Sofa Set', 'Dining Area'], desc: 'Generous family room with king and twin beds, perfect for families of up to five.' },
    { name: 'Junior Suite', base: 16500, maxOcc: 3, adults: 2, children: 2, bed: 'King', size: 600, extraPerson: 2000, extraBed: 2500, color: '#be185d', grad: 'linear-gradient(135deg,#9d174d,#f472b6)', icon: 'bi-house-heart',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Coffee Machine', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Rain Shower', 'Sea View Balcony', 'Living Room', 'Bathrobe & Slippers'], desc: 'Suite with separate sitting area, sea-facing balcony and luxury bath.' },
    { name: 'Executive Suite', base: 22000, maxOcc: 4, adults: 3, children: 2, bed: 'King', size: 780, extraPerson: 2500, extraBed: 3000, color: '#0b3b66', grad: 'linear-gradient(135deg,#0b1c33,#1f4a7a)', icon: 'bi-building',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Coffee Machine', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Jacuzzi', 'Sea View Balcony', 'Living Room', 'Dining Area', 'Work Desk', 'Bathrobe & Slippers'], desc: 'Executive suite with living & dining room, jacuzzi and panoramic ocean views.' },
    { name: 'Presidential Suite', base: 55000, maxOcc: 4, adults: 4, children: 2, bed: 'King', size: 1650, extraPerson: 4000, extraBed: 4000, color: '#a8822f', grad: 'linear-gradient(135deg,#7c5a14,#d4b061)', icon: 'bi-award',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Coffee Machine', 'In-room Safe', 'Hair Dryer', 'Bathtub', 'Jacuzzi', 'Sea View Balcony', 'Living Room', 'Dining Area', 'Kitchenette', 'Butler Service', 'Work Desk', 'Bathrobe & Slippers'], desc: 'The crown of Grand Horizon — two bedrooms, private butler, kitchenette and wraparound terrace.' },
    { name: 'Honeymoon Suite', base: 19500, maxOcc: 2, adults: 2, children: 0, bed: 'King', size: 650, extraPerson: 0, extraBed: 0, color: '#db2777', grad: 'linear-gradient(135deg,#be123c,#fb7185)', icon: 'bi-heart',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Coffee Machine', 'In-room Safe', 'Jacuzzi', 'Rain Shower', 'Sea View Balcony', 'Living Room', 'Bathrobe & Slippers'], desc: 'Romantic suite with jacuzzi, floral décor and sunset views over the bay.' },
    { name: 'Connecting Room', base: 15000, maxOcc: 6, adults: 4, children: 2, bed: 'Twin', size: 640, extraPerson: 1500, extraBed: 2000, color: '#4338ca', grad: 'linear-gradient(135deg,#3730a3,#818cf8)', icon: 'bi-arrows-angle-expand',
      amenities: ['Air Conditioning', 'Smart TV', 'Free Wi-Fi', 'Mini Bar', 'Electric Kettle', 'In-room Safe', 'Hair Dryer', 'Connecting Door', 'Work Desk'], desc: 'Two interconnected rooms — ideal for families and small groups travelling together.' }
  ];

  C.FLOOR_PLAN = [
    { number: 0, name: 'Ground Floor', description: 'Main lobby, reception & concierge, Horizon All-Day Dining, business centre and pool deck access.', rooms: [] },
    { number: 1, name: '1st Floor', description: 'Standard and Deluxe rooms with garden and pool views.', rooms: [['Standard', 10], ['Deluxe', 10]] },
    { number: 2, name: '2nd Floor', description: 'Deluxe and Superior Deluxe rooms, plus connecting rooms for families.', rooms: [['Deluxe', 8], ['Superior Deluxe', 10], ['Connecting Room', 2]] },
    { number: 3, name: '3rd Floor', description: 'Executive floor with executive lounge access.', rooms: [['Executive', 20]] },
    { number: 4, name: '4th Floor', description: 'Family floor with kids-friendly family and connecting rooms.', rooms: [['Family Room', 14], ['Connecting Room', 4]] },
    { number: 5, name: '5th Floor', description: 'Junior suites and honeymoon suites with sea-facing balconies.', rooms: [['Junior Suite', 12], ['Honeymoon Suite', 4]] },
    { number: 6, name: '6th Floor', description: 'Executive suites with panoramic Bay of Bengal views.', rooms: [['Executive Suite', 14]] },
    { number: 7, name: '7th Floor', description: 'Presidential & Premium suites — the sky floor with private terrace access.', rooms: [['Presidential Suite', 2], ['Premium', 8], ['Honeymoon Suite', 2]] }
  ];

  const M_FIRST = ['Rahim', 'Karim', 'Tanvir', 'Arif', 'Sajid', 'Imran', 'Fahim', 'Nayeem', 'Rakib', 'Shakil', 'Mahmud', 'Rafiq', 'Jahid', 'Habib', 'Sohel', 'Mizanur', 'Kamrul', 'Shafiq', 'Anisur', 'Tareq', 'Mehedi', 'Rashed', 'Asif', 'Zubair', 'Sabbir', 'Nazmul', 'Fazlul', 'Ashraf', 'Riyad', 'Tahsin', 'Sakib', 'Mushfiq', 'Towhid', 'Ehsan', 'Faisal', 'Shahriar', 'Monir', 'Golam', 'Abdullah', 'Ahsan', 'Rezaul', 'Ziaul', 'Saiful', 'Mosharraf', 'Nasir', 'Obaidul', 'Rubel', 'Shamim', 'Wasim', 'Yasin'];
  const F_FIRST = ['Fatema', 'Ayesha', 'Nusrat', 'Sadia', 'Tasnim', 'Farzana', 'Sharmin', 'Nasrin', 'Rumana', 'Shirin', 'Taslima', 'Mahmuda', 'Jannatul', 'Afroza', 'Sumaiya', 'Nabila', 'Raisa', 'Tahmina', 'Lamia', 'Sabrina', 'Mithila', 'Anika', 'Rifat', 'Shabnam', 'Munira', 'Ishrat', 'Labiba', 'Samira', 'Tanjila', 'Kohinoor', 'Dilruba', 'Parveen', 'Rokeya', 'Selina', 'Moushumi'];
  const SURNAMES = ['Rahman', 'Hossain', 'Ahmed', 'Chowdhury', 'Islam', 'Khan', 'Uddin', 'Hasan', 'Alam', 'Akter', 'Karim', 'Siddique', 'Mahmud', 'Sarker', 'Talukder', 'Miah', 'Bhuiyan', 'Haque', 'Kabir', 'Mollah', 'Sheikh', 'Majumder', 'Biswas', 'Das', 'Saha', 'Roy', 'Paul', 'Barua', 'Chakma', 'Bepari', 'Rabbani', 'Faruque', 'Molla', 'Patwary', 'Sultana', 'Begum', 'Nahar', 'Ferdous'];
  const HINDU_FIRST_M = ['Sourav', 'Ananda', 'Pritam', 'Subrata', 'Debashish', 'Arnab'];
  const HINDU_FIRST_F = ['Priyanka', 'Mousumi', 'Ananya', 'Sraboni', 'Tanushree'];
  const CITIES = [
    { city: 'Dhaka', w: 34, areas: ['House 12, Road 7, Dhanmondi', 'Road 45, Gulshan-2', 'House 9, Road 11, Banani', 'Sector 7, Uttara', 'Mirpur DOHS', 'Block D, Bashundhara R/A', 'Iqbal Road, Mohammadpur', 'Shantinagar', 'Baridhara DOHS', 'Lalmatia Block C', 'Motijheel C/A', 'Wari'] },
    { city: 'Chattogram', w: 18, areas: ['Agrabad C/A', 'GEC Circle', 'Khulshi Hill', 'Nasirabad H/S', 'Panchlaish R/A', 'Halishahar'] },
    { city: 'Sylhet', w: 9, areas: ['Zindabazar', 'Uposhohor Block B', 'Amberkhana', 'Shibganj', 'Mirabazar'] },
    { city: "Cox's Bazar", w: 4, areas: ['Kolatoli Road', 'Jhilonja', 'Hotel Motel Zone', 'Bazarghata'] },
    { city: 'Rajshahi', w: 6, areas: ['Shaheb Bazar', 'Uposhohor', 'Kazla', 'Padma Residential'] },
    { city: 'Khulna', w: 5, areas: ['Sonadanga R/A', 'Khalishpur', 'Boyra', 'KDA Avenue'] },
    { city: 'Barishal', w: 3, areas: ['Sadar Road', 'Band Road', 'Nathullabad'] },
    { city: 'Rangpur', w: 3, areas: ['Jahaj Company More', 'Dhap', 'Lalbagh'] },
    { city: 'Mymensingh', w: 3, areas: ['Ganginarpar', 'Charpara', 'Kachari Road'] },
    { city: 'Cumilla', w: 4, areas: ['Kandirpar', 'Jhautola', 'Tomsom Bridge'] },
    { city: 'Narayanganj', w: 3, areas: ['Chashara', 'Fatullah', 'Siddhirganj'] },
    { city: 'Gazipur', w: 3, areas: ['Joydebpur', 'Tongi', 'Board Bazar'] },
    { city: 'Bogura', w: 2, areas: ['Satmatha', 'Malatinagar'] },
    { city: 'Jashore', w: 2, areas: ['Ghop Road', 'Doratana'] }
  ];
  const FOREIGN = [
    { nat: 'Indian', names: ['Rohit Sharma', 'Ananya Iyer', 'Vikram Mehta', 'Sneha Banerjee', 'Arjun Kapoor', 'Kavita Nair', 'Rajesh Gupta'], cc: '+91 98', pp: 'Z', city: 'Kolkata, India' },
    { nat: 'British', names: ['James Whitfield', 'Emily Clarke', 'Oliver Bennett', 'Charlotte Hughes'], cc: '+44 77', pp: '5', city: 'London, United Kingdom' },
    { nat: 'American', names: ['Michael Turner', 'Sarah Mitchell', 'David Coleman', 'Jessica Ward'], cc: '+1 415', pp: '5', city: 'San Francisco, USA' },
    { nat: 'Japanese', names: ['Hiroshi Tanaka', 'Yuki Sato', 'Kenji Watanabe'], cc: '+81 90', pp: 'TK', city: 'Tokyo, Japan' },
    { nat: 'Chinese', names: ['Wei Zhang', 'Li Na Chen', 'Jun Liu'], cc: '+86 139', pp: 'E', city: 'Kunming, China' },
    { nat: 'Malaysian', names: ['Ahmad Faizal', 'Nurul Huda', 'Lim Wei Jie'], cc: '+60 12', pp: 'A', city: 'Kuala Lumpur, Malaysia' },
    { nat: 'German', names: ['Lukas Schneider', 'Anna Fischer', 'Jonas Weber'], cc: '+49 151', pp: 'C', city: 'Berlin, Germany' },
    { nat: 'Australian', names: ['Liam O\'Connor', 'Chloe Robinson'], cc: '+61 4', pp: 'PA', city: 'Sydney, Australia' },
    { nat: 'Thai', names: ['Somchai Prasert', 'Pimchanok Srisai'], cc: '+66 81', pp: 'AA', city: 'Bangkok, Thailand' },
    { nat: 'South Korean', names: ['Min-jun Park', 'Seo-yeon Kim'], cc: '+82 10', pp: 'M', city: 'Seoul, South Korea' },
    { nat: 'Nepali', names: ['Bikash Shrestha', 'Sunita Gurung'], cc: '+977 98', pp: 'PA', city: 'Kathmandu, Nepal' }
  ];
  const COMPANIES = ['Meghna Textiles Ltd.', 'Padma Telecom Ltd.', 'Karnaphuli Shipping Lines', 'Jamuna Agro Industries', 'Surma Pharmaceuticals', 'Delta Steel Mills', 'Shapla Bank PLC', 'Teesta Garments Ltd.', 'Rupsha Logistics', 'Bengal Tiger Software', 'Buriganga Cement Co.', 'Sundarban Insurance PLC', 'Dhaleshwari Power Ltd.', 'Kirtonkhola Foods'];

  /* ---------- Seeded RNG ---------- */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }


  /* Revenue archive for closed periods before the live data window (deterministic per month) */
  function archive(liveStart) {
    const season = [0.80, 0.76, 0.64, 0.57, 0.47, 0.37, 0.34, 0.39, 0.45, 0.60, 0.71, 0.78];
    const adrF = [1.12, 1.08, 1.0, 0.98, 0.9, 0.82, 0.8, 0.84, 0.88, 0.96, 1.06, 1.15];
    const out = [];
    const endYm = DU.ym(liveStart);
    for (let k = 25; k >= 0; k--) {
      const ym = DU.addMonths(endYm, -k);
      const dim = DU.daysInMonth(ym);
      const before = Math.max(0, Math.min(dim, DU.diff(ym + '-01', liveStart)));
      if (before <= 0) continue;
      const r = mulberry32(Number(ym.replace('-', '')) * 7919);
      const m = Number(ym.slice(5, 7)) - 1;
      const occ = season[m] + (r() - 0.5) * 0.05;
      const adr = Math.round(10400 * adrF[m] + (r() - 0.5) * 500);
      const roomNights = Math.round(120 * before * occ);
      const rooms = Math.round(roomNights * adr * 1.265); // gross incl. service charge & VAT
      out.push({ ym, days: before, occupancy: +(occ * 100).toFixed(1), adr, roomNights, rooms, fnb: Math.round(rooms * (0.12 + r() * 0.04)), services: Math.round(rooms * (0.05 + r() * 0.02)), bookings: Math.round(roomNights / 2.6), cancellations: Math.round(roomNights / 2.6 * 0.06) });
    }
    return out;
  }

  function generate(T) {
    const rnd = mulberry32(88224466);
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const chance = p => rnd() < p;
    const wpick = (items) => { const tot = items.reduce((s, x) => s + x[1], 0); let r = rnd() * tot; for (const it of items) { if ((r -= it[1]) <= 0) return it[0]; } return items[0][0]; };
    const pad = (n, l) => String(n).padStart(l, '0');
    const digits = n => { let s = ''; for (let i = 0; i < n; i++) s += int(0, 9); return s; };
    const alnum = n => { const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < n; i++) s += ch[int(0, ch.length - 1)]; return s; };
    const time = (h1, h2) => pad(int(h1, h2), 2) + ':' + pad(pick([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]), 2);

    const S = {
      meta: { version: 4, seedDate: T, lastRoll: T, seq: {} },
      settings: {
        hotel: {
          name: 'Grand Horizon Hotel & Resort', shortName: 'Grand Horizon', tagline: 'Where the sea meets serenity',
          address: 'Plot 21, Kolatoli Road, Hotel-Motel Zone', city: "Cox's Bazar", postcode: '4700', country: 'Bangladesh',
          phone: '+880 1844-210210', phone2: '+880 341-52210', email: 'reservations@grandhorizon-demo.com.bd', website: 'www.grandhorizon-demo.com.bd',
          bin: '004512398-0103', tradeLicense: 'TRAD/CXB/2019/04417', tin: '582014739661', logo: '', stars: 5
        },
        currency: 'BDT', currencySymbol: '৳', timezone: 'Asia/Dhaka', dateFormat: 'DD-MM-YYYY', timeFormat: '12-hour', country: 'Bangladesh',
        checkInTime: '14:00', checkOutTime: '12:00', earlyCheckInFee: 50, lateCheckOutFee: 50,
        vatRate: 15, serviceChargeRate: 10, sdRate: 0, vatInclusive: false, vatRegNo: '004512398-0103',
        invoice: { bookingPrefix: 'BK-', invoicePrefix: 'INV-', receiptPrefix: 'MR-', footer: 'Thank you for staying with Grand Horizon. We look forward to welcoming you again!', terms: 'Check-in 2:00 PM · Check-out 12:00 PM. Valid photo ID (NID/Passport) is mandatory at check-in. Cancellations within 48 hours of arrival are subject to one night\'s charge.', showBin: true, showSignature: true },
        booking: { minAdvancePercent: 30, allowOverbooking: false, autoConfirm: true, holdHours: 24, cancellationHours: 48, cancellationFeeNights: 1, defaultSource: 'Walk-in' },
        notifications: { newBooking: true, checkIn: true, checkOut: true, lowStock: true, maintenance: true, payment: true, sms: true, email: true },
        language: 'en', theme: 'light', autoRoll: true,
        gateways: [
          { id: 'gw1', name: 'SSLCommerz', merchantId: 'grandhorizon_demo', apiKey: 'demo_store_7f3a91c2', secretKey: 'demo_secret_••••••', mode: 'Sandbox', enabled: true, color: '#1d4ed8', methods: 'Visa, Mastercard, Amex, bKash, Nagad, Rocket, Internet Banking' },
          { id: 'gw2', name: 'bKash Payment Gateway', merchantId: '01844210210', apiKey: 'demo_app_key_4b8e', secretKey: 'demo_app_secret_••••', mode: 'Sandbox', enabled: true, color: '#e2136e', methods: 'bKash Tokenized Checkout' },
          { id: 'gw3', name: 'aamarPay', merchantId: 'aamarpay_demo_ghr', apiKey: 'demo_signature_key_92c1', secretKey: 'demo_secret_••••••', mode: 'Sandbox', enabled: false, color: '#f59e0b', methods: 'Cards, Mobile Banking, Internet Banking' },
          { id: 'gw4', name: 'ShurjoPay', merchantId: 'sp_demo_grandhorizon', apiKey: 'demo_username_sp', secretKey: 'demo_password_••••', mode: 'Sandbox', enabled: false, color: '#16a34a', methods: 'Cards, bKash, Nagad, Upay, Internet Banking' }
        ]
      },
      categories: C.CATEGORIES.map((c, i) => ({ id: 'CAT-' + (i + 1), name: c.name, basePrice: c.base, maxOcc: c.maxOcc, adults: c.adults, children: c.children, bed: c.bed, size: c.size, extraPerson: c.extraPerson, extraBed: c.extraBed, color: c.color, grad: c.grad, icon: c.icon, amenities: c.amenities.slice(), description: c.desc })),
      floors: [], rooms: [], guests: [], bookings: [], payments: [], services: [], menuCategories: [], menuItems: [], tables: [], orders: [],
      hkTasks: [], maintenance: [], discounts: [], inventoryCategories: [], inventory: [], stockMoves: [], suppliers: [], purchases: [], employees: [], roles: [],
      notifications: [], activity: [], revenueArchive: []
    };
    const seq = S.meta.seq;
    const next = (k, start) => { seq[k] = (seq[k] || start) + 1; return seq[k]; };

    /* ---------- Floors & rooms ---------- */
    C.FLOOR_PLAN.forEach(f => {
      S.floors.push({ id: 'F-' + f.number, number: f.number, name: f.name, description: f.description, facilities: f.number === 0 ? ['Lobby', 'Reception', 'Restaurant', 'Business Centre', 'Pool Deck'] : [] });
      let idx = 0;
      const total = f.rooms.reduce((s, r) => s + r[1], 0);
      f.rooms.forEach(([catName, count]) => {
        const cat = C.CATEGORIES.find(c => c.name === catName);
        for (let i = 0; i < count; i++) {
          idx++;
          const num = f.number * 100 + idx;
          const seaSide = idx <= Math.ceil(total / 2);
          const view = seaSide ? 'Sea View' : (f.number <= 2 ? (idx % 3 === 0 ? 'Garden View' : 'Pool View') : 'Hill View');
          let bed = cat.bed;
          if (catName === 'Standard') bed = idx % 3 === 0 ? 'Twin' : 'Double';
          if (catName === 'Deluxe') bed = idx % 4 === 0 ? 'Twin' : 'Queen';
          const price = Math.round((cat.base * (seaSide ? 1.1 : 1)) / 100) * 100;
          S.rooms.push({
            id: 'R-' + num, number: String(num), name: `${view} ${catName}`, floorId: 'F-' + f.number, wing: seaSide ? 'Sea View Wing' : 'Hill View Wing',
            category: catName, type: view, bedType: bed, maxOcc: cat.maxOcc, adults: cat.adults, children: cat.children,
            basePrice: price, extraPersonCharge: cat.extraPerson, extraBedCharge: cat.extraBed, amenities: cat.amenities.slice(),
            description: cat.desc, images: 4, status: 'Available', hkStatus: 'Inspected', smoking: false, notes: ''
          });
        }
      });
    });

    /* ---------- Employees ---------- */
    const EMP = [
      ['Tanvir Ahmed', 'General Manager', 'Management', 185000, 'Admin', 'General (9:00 AM – 6:00 PM)'],
      ['Nusrat Jahan Chowdhury', 'Front Office Manager', 'Reception', 95000, 'Manager', 'General (9:00 AM – 6:00 PM)'],
      ['Sajid Hasan', 'Senior Receptionist', 'Reception', 42000, 'Receptionist', 'Morning (6:00 AM – 2:00 PM)'],
      ['Farzana Akter', 'Receptionist', 'Reception', 34000, 'Receptionist', 'Evening (2:00 PM – 10:00 PM)'],
      ['Mehedi Islam', 'Night Auditor', 'Reception', 38000, 'Receptionist', 'Night (10:00 PM – 6:00 AM)'],
      ['Kamrul Hossain', 'Chief Accountant', 'Accounts', 88000, 'Accountant', 'General (9:00 AM – 6:00 PM)'],
      ['Sharmin Sultana', 'Executive Housekeeper', 'Housekeeping', 62000, 'Manager', 'General (9:00 AM – 6:00 PM)'],
      ['Rubel Miah', 'Room Attendant', 'Housekeeping', 18500, 'Housekeeping Staff', 'Morning (6:00 AM – 2:00 PM)'],
      ['Rokeya Begum', 'Room Attendant', 'Housekeeping', 18500, 'Housekeeping Staff', 'Morning (6:00 AM – 2:00 PM)'],
      ['Shamim Uddin', 'Room Attendant', 'Housekeeping', 18000, 'Housekeeping Staff', 'Evening (2:00 PM – 10:00 PM)'],
      ['Selina Akter', 'Housekeeping Supervisor', 'Housekeeping', 30000, 'Housekeeping Staff', 'Morning (6:00 AM – 2:00 PM)'],
      ['Chef Ashraf Kabir', 'Executive Chef', 'Restaurant', 135000, 'Restaurant Staff', 'General (9:00 AM – 6:00 PM)'],
      ['Riyad Sarker', 'Restaurant Supervisor', 'Restaurant', 36000, 'Restaurant Staff', 'Evening (2:00 PM – 10:00 PM)'],
      ['Abdullah Al Mamun', 'Chief Engineer', 'Maintenance', 78000, 'Manager', 'General (9:00 AM – 6:00 PM)'],
      ['Zubair Talukder', 'Electrician', 'Maintenance', 26000, 'Housekeeping Staff', 'Morning (6:00 AM – 2:00 PM)'],
      ['Nasir Bepari', 'Plumber / AC Technician', 'Maintenance', 25000, 'Housekeeping Staff', 'Evening (2:00 PM – 10:00 PM)'],
      ['Golam Mostafa', 'Security Supervisor', 'Security', 28000, 'Receptionist', 'Night (10:00 PM – 6:00 AM)'],
      ['Tahmina Rahman', 'Sales & Reservations Executive', 'Reception', 45000, 'Receptionist', 'General (9:00 AM – 6:00 PM)']
    ];
    EMP.forEach((e, i) => {
      S.employees.push({
        id: 'EMP-' + pad(i + 1, 3), name: e[0], designation: e[1], department: e[2], salary: e[3], role: e[4], shift: e[5],
        phone: '+8801' + pick(['7', '8', '9', '5', '6', '3']) + digits(8), email: e[0].toLowerCase().replace(/^chef /, '').replace(/[^a-z ]/g, '').trim().split(' ').slice(0, 2).join('.') + '@grandhorizon-demo.com.bd',
        joinDate: DU.add(T, -int(120, 2400)), status: i === 15 ? 'On Leave' : 'Active', nid: digits(10), address: pick(CITIES[3].areas) + ", Cox's Bazar",
        gender: /Nusrat|Farzana|Sharmin|Rokeya|Selina|Tahmina/.test(e[0]) ? 'Female' : 'Male', rating: (3.8 + rnd() * 1.2).toFixed(1)
      });
    });
    const empBy = d => S.employees.filter(e => e.department === d);
    const frontStaff = empBy('Reception').map(e => e.id);
    const hkStaff = S.employees.filter(e => e.department === 'Housekeeping' && e.role === 'Housekeeping Staff').map(e => e.id);
    const techStaff = ['EMP-014', 'EMP-015', 'EMP-016'];

    /* ---------- Roles ---------- */
    const MODS = C.PERM_MODULES;
    const roleDef = {
      'Admin': () => [1, 1, 1, 1],
      'Manager': m => m === 'Settings' ? [1, 0, 1, 0] : [1, 1, 1, m === 'Staff' ? 0 : 1],
      'Receptionist': m => ['Dashboard', 'Rooms', 'Bookings', 'Front Desk', 'Guests', 'Services', 'Payments', 'Invoices'].includes(m) ? [1, 1, 1, 0] : (['Housekeeping', 'Restaurant', 'Discounts'].includes(m) ? [1, 0, 0, 0] : [0, 0, 0, 0]),
      'Accountant': m => ['Payments', 'Invoices', 'Reports', 'Purchases', 'Discounts'].includes(m) ? [1, 1, 1, 0] : (['Dashboard', 'Bookings', 'Guests', 'Inventory'].includes(m) ? [1, 0, 0, 0] : [0, 0, 0, 0]),
      'Housekeeping Staff': m => ['Housekeeping', 'Maintenance'].includes(m) ? [1, 1, 1, 0] : (['Rooms', 'Inventory'].includes(m) ? [1, 0, 0, 0] : [0, 0, 0, 0]),
      'Restaurant Staff': m => m === 'Restaurant' ? [1, 1, 1, 0] : (['Inventory', 'Guests'].includes(m) ? [1, 0, 0, 0] : [0, 0, 0, 0])
    };
    C.ROLES.forEach(r => {
      const perms = {}; MODS.forEach(m => { const p = roleDef[r](m); perms[m] = { view: !!p[0], create: !!p[1], edit: !!p[2], delete: !!p[3] }; });
      S.roles.push({ name: r, description: { 'Admin': 'Full system access including settings & user management', 'Manager': 'Operational management across departments', 'Receptionist': 'Front desk, reservations, check-in/out & payments', 'Accountant': 'Payments, invoices, purchases & financial reports', 'Housekeeping Staff': 'Room cleaning tasks & maintenance requests', 'Restaurant Staff': 'Restaurant orders, kitchen & tables' }[r], perms, users: S.employees.filter(e => e.role === r).length });
    });

    /* ---------- Guests ---------- */
    const usedNames = new Set();
    function makeBdGuest(i) {
      const female = chance(0.36);
      let first, last;
      for (let tries = 0; tries < 20; tries++) {
        const hindu = chance(0.08);
        first = female ? (hindu ? pick(HINDU_FIRST_F) : pick(F_FIRST)) : (hindu ? pick(HINDU_FIRST_M) : pick(M_FIRST));
        last = hindu ? pick(['Das', 'Saha', 'Roy', 'Paul', 'Biswas', 'Chakraborty', 'Sen']) : pick(SURNAMES.filter(s => female || !['Akter', 'Sultana', 'Begum', 'Nahar'].includes(s)));
        if (!usedNames.has(first + last)) break;
      }
      usedNames.add(first + last);
      const c = wpick(CITIES.map(x => [x, x.w]));
      const type = wpick([['Individual', 74], ['Corporate', 19], ['Group', 7]]);
      const name = first + ' ' + last;
      return {
        name, gender: female ? 'Female' : 'Male', nationality: 'Bangladeshi', phone: '+8801' + pick(['7', '8', '9', '5', '6', '3', '1']) + digits(8),
        email: (first + '.' + last).toLowerCase() + int(1, 99) + '@' + pick(['gmail.com', 'yahoo.com', 'outlook.com', 'gmail.com', 'gmail.com']),
        address: pick(c.areas) + ', ' + c.city, city: c.city, nid: chance(0.5) ? digits(10) : digits(17), passport: chance(0.25) ? pick(['A', 'B', 'E']) + digits(8) : '',
        dob: DU.add(T, -int(22 * 365, 65 * 365)), type, company: type === 'Corporate' ? pick(COMPANIES) : (type === 'Group' ? pick(['Dhaka University Alumni Tour', 'Rotary Club Chattogram', 'Family Reunion Trip', 'Sylhet Traders Association', 'Wedding Party']) : '')
      };
    }
    function makeForeignGuest() {
      const f = pick(FOREIGN);
      let name = pick(f.names);
      if (usedNames.has(name)) name = pick(f.names);
      usedNames.add(name);
      const female = /Ananya|Sneha|Kavita|Emily|Charlotte|Sarah|Jessica|Yuki|Li Na|Nurul|Anna|Chloe|Pimchanok|Seo-yeon|Sunita/.test(name);
      return {
        name, gender: female ? 'Female' : 'Male', nationality: f.nat, phone: f.cc + digits(8), email: name.toLowerCase().replace(/[^a-z ]/g, '').replace(' ', '.') + '@' + pick(['gmail.com', 'outlook.com', 'mail.com']),
        address: f.city, city: f.city, nid: '', passport: f.pp + digits(8 - f.pp.length + 1), dob: DU.add(T, -int(25 * 365, 62 * 365)), type: chance(0.3) ? 'Corporate' : 'Individual', company: ''
      };
    }
    const PREFS = ['High floor', 'Sea-facing room', 'Extra pillows', 'Non-smoking', 'Late check-out when possible', 'Vegetarian meals', 'Airport pickup', 'Quiet room away from lift', 'King bed', 'Halal food only', 'Feather-free pillows', 'Twin beds', 'Early breakfast'];
    const NGUESTS = 380;
    for (let i = 0; i < NGUESTS; i++) {
      const g = chance(0.13) ? makeForeignGuest() : makeBdGuest(i);
      if (g.type === 'Corporate' && !g.company) g.company = pick(COMPANIES);
      S.guests.push(Object.assign({
        id: 'G-' + (1001 + i), vip: chance(0.07), blacklisted: false, preferences: chance(0.5) ? [pick(PREFS), pick(PREFS)].filter((v, k, a) => a.indexOf(v) === k) : [],
        notes: '', createdAt: DU.add(T, -int(40, 900)), emergencyContact: ''
      }, g));
    }
    S.guests[17].blacklisted = true; S.guests[17].notes = 'Unpaid balance from previous stay and damage to room fixtures. Manager approval required.';
    S.guests[143].blacklisted = true; S.guests[143].notes = 'Misconduct with staff reported on last visit.';
    [3, 8, 21, 40, 77, 102].forEach(k => { S.guests[k].vip = true; });
    S.guests[3].notes = 'Board member, Meghna Textiles. Prefers Executive Suite 6xx, sea side.'; S.guests[3].type = 'Corporate'; S.guests[3].company = 'Meghna Textiles Ltd.';
    seq.guest = 1000 + NGUESTS;

    // Weighted guest picker: some repeat guests, avoid blacklisted
    const repeatPool = S.guests.filter((g, i) => i % 9 === 0 && !g.blacklisted);
    const guestCursor = { i: 0 };
    const order = S.guests.map((g, i) => i).filter(i => !S.guests[i].blacklisted).sort(() => rnd() - 0.5);
    function nextGuest() {
      if (chance(0.16)) return pick(repeatPool);
      const g = S.guests[order[guestCursor.i % order.length]]; guestCursor.i++; return g;
    }

    /* ---------- Services ---------- */
    const SV = [
      ['Airport Pickup', 'Transport', 'Pickup from Cox\'s Bazar Airport in a private sedan / microbus.', 'Fixed', 1500, 'bi-airplane'],
      ['Airport Drop', 'Transport', 'Drop to Cox\'s Bazar Airport, 2 hrs before flight.', 'Fixed', 1500, 'bi-airplane-engines'],
      ['Swimming Pool Access', 'Spa & Wellness', 'Infinity pool access for visitors (complimentary for in-house guests).', 'Per Person', 800, 'bi-water'],
      ['Gym & Fitness Centre', 'Spa & Wellness', 'Day pass for fully equipped fitness centre.', 'Per Person', 500, 'bi-heart-pulse'],
      ['Signature Spa Therapy', 'Spa & Wellness', 'Aromatherapy full-body treatment at Horizon Spa.', 'Per Hour', 4500, 'bi-flower1'],
      ['Thai Massage', 'Spa & Wellness', 'Traditional Thai massage by certified therapists.', 'Per Hour', 3200, 'bi-person-arms-up'],
      ['Laundry (per piece)', 'Laundry', 'Wash & press service, 24-hour turnaround.', 'Quantity Based', 90, 'bi-basket'],
      ['Express Laundry', 'Laundry', 'Same-day express wash & press (4 hours).', 'Quantity Based', 160, 'bi-lightning'],
      ['Room Service Charge', 'Room Service', 'In-room dining tray service charge.', 'Fixed', 200, 'bi-bell'],
      ['Conference Hall (Sagorika)', 'Banquet & Events', 'Capacity 250, with projector, sound & stage.', 'Per Hour', 12000, 'bi-easel'],
      ['Meeting Room (Inani)', 'Banquet & Events', 'Boardroom for 16 with video conferencing.', 'Per Hour', 3500, 'bi-people'],
      ['Banquet Hall (Grand Ballroom)', 'Banquet & Events', 'Grand ballroom for weddings and gala dinners (full day).', 'Fixed', 180000, 'bi-stars'],
      ['Car Rental — Marine Drive', 'Transport', 'AC car with driver for Marine Drive / Himchari trip (8 hrs).', 'Fixed', 5500, 'bi-car-front'],
      ['Inani & Himchari Tour', 'Tour', 'Guided half-day tour to Inani beach and Himchari waterfall.', 'Per Person', 2800, 'bi-signpost-2'],
      ['Saint Martin\'s Day Tour', 'Tour', 'Day trip by sea-truck & ship including lunch.', 'Per Person', 7500, 'bi-tsunami'],
      ['Extra Bed', 'Extra Bed', 'Roll-away extra bed with linen.', 'Per Night', 2000, 'bi-plus-square'],
      ['Breakfast Buffet', 'Restaurant', 'International & Bangladeshi breakfast buffet.', 'Per Person', 1100, 'bi-cup-hot'],
      ['Lunch Buffet', 'Restaurant', 'Lunch buffet with seafood live station.', 'Per Person', 1850, 'bi-egg-fried'],
      ['Dinner Buffet', 'Restaurant', 'Seafood BBQ dinner buffet on the pool deck.', 'Per Person', 2400, 'bi-fire'],
      ['Minibar Consumption', 'Minibar', 'Items consumed from in-room minibar.', 'Quantity Based', 250, 'bi-cup-straw'],
      ['Baby Cot', 'Miscellaneous', 'Baby cot with linen (subject to availability).', 'Per Night', 0, 'bi-balloon-heart']
    ];
    SV.forEach((s, i) => S.services.push({ id: 'SV-' + pad(i + 1, 3), name: s[0], category: s[1], description: s[2], pricingType: s[3], price: s[4], vat: 15, availability: /Pool|Gym/.test(s[0]) ? '6:00 AM – 10:00 PM' : (/Spa|Massage/.test(s[0]) ? '10:00 AM – 9:00 PM' : '24 Hours'), status: i === 20 ? 'Inactive' : 'Active', icon: s[5] }));

    /* ---------- Restaurant ---------- */
    S.menuCategories = ['Bangladeshi', 'Seafood', 'Continental', 'Asian', 'Soups & Salads', 'Breads & Rice', 'Beverages', 'Desserts'].map((n, i) => ({ id: 'MC-' + (i + 1), name: n, icon: ['bi-fire', 'bi-water', 'bi-egg-fried', 'bi-yin-yang', 'bi-cup-hot', 'bi-basket2', 'bi-cup-straw', 'bi-cake2'][i], color: ['#ea7a12', '#0891b2', '#2563eb', '#dc2626', '#16a34a', '#a8822f', '#7c3aed', '#db2777'][i] }));
    const MI = [
      ['Kacchi Biryani (Mutton)', 'Bangladeshi', 680, 30], ['Morog Polao', 'Bangladeshi', 520, 25], ['Beef Tehari', 'Bangladeshi', 450, 20], ['Shorshe Ilish', 'Bangladeshi', 850, 25],
      ['Chicken Rezala', 'Bangladeshi', 490, 25], ['Mutton Kala Bhuna', 'Bangladeshi', 650, 30], ['Bhuna Khichuri with Egg', 'Bangladeshi', 380, 20], ['Rupchanda Fry (Pomfret)', 'Seafood', 950, 20],
      ['Grilled Lobster Thermidor', 'Seafood', 3200, 35], ['Tiger Prawn Masala', 'Seafood', 1450, 25], ['Coral Fish BBQ', 'Seafood', 1100, 30], ['Club Sandwich', 'Continental', 480, 15],
      ['Beef Burger with Fries', 'Continental', 560, 18], ['Margherita Pizza (10")', 'Continental', 890, 20], ['Chicken Alfredo Pasta', 'Continental', 720, 20], ['Thai Fried Rice', 'Asian', 540, 18],
      ['Chicken Cashew Nut', 'Asian', 620, 20], ['Tom Yum Soup (Prawn)', 'Soups & Salads', 520, 15], ['Caesar Salad', 'Soups & Salads', 450, 10], ['Plain Steamed Rice', 'Breads & Rice', 150, 10],
      ['Butter Naan', 'Breads & Rice', 90, 10], ['Fresh Lime Soda', 'Beverages', 180, 5], ['Mango Lassi', 'Beverages', 240, 5], ['Cappuccino', 'Beverages', 290, 5],
      ['Green Coconut', 'Beverages', 160, 3], ['Mineral Water (1L)', 'Beverages', 80, 1], ['Roshmalai', 'Desserts', 220, 5], ['Chocolate Lava Cake', 'Desserts', 480, 15], ['Mishti Doi', 'Desserts', 160, 2]
    ];
    MI.forEach((m, i) => S.menuItems.push({ id: 'MI-' + pad(i + 1, 3), name: m[0], category: m[1], price: m[2], prepTime: m[3], veg: /Salad|Lassi|Soda|Coconut|Water|Cappuccino|Roshmalai|Doi|Naan|Rice|Pizza|Cake/.test(m[0]) && !/Fried Rice/.test(m[0]), available: i !== 8 || true, popular: [0, 3, 7, 9, 23].includes(i), description: '' }));
    for (let i = 1; i <= 12; i++) S.tables.push({ id: 'T-' + i, name: 'Table ' + pad(i, 2), seats: [2, 2, 4, 4, 4, 6, 4, 4, 2, 6, 8, 4][i - 1], area: i <= 8 ? 'Main Dining' : 'Sea-view Terrace', status: 'Free' });
    ['P1', 'P2', 'P3'].forEach(p => S.tables.push({ id: 'T-' + p, name: 'Pool Deck ' + p, seats: 4, area: 'Pool Deck', status: 'Free' }));

    /* ---------- Discounts ---------- */
    const DSC = [
      ['Victory Day Celebration', 'VICTORY16', 'Seasonal Discount', 'percent', 16, -10, 20, 10000, [], 6000, 500, 'Celebrate 16 December with 16% off room charges.'],
      ['Welcome Coupon', 'WELCOME10', 'Coupon Code', 'percent', 10, -60, 120, 5000, [], 3000, 1000, 'First-time guest welcome offer.'],
      ['Long Stay Saver (5+ nights)', 'LONGSTAY15', 'Long Stay Discount', 'percent', 15, -90, 180, 0, [], 25000, 0, 'Automatically applied for stays of 5 nights or more.', { minNights: 5, auto: true }],
      ['Early Bird (30 days advance)', 'EARLYBIRD12', 'Early Booking Discount', 'percent', 12, -45, 200, 0, [], 15000, 0, 'Book 30+ days in advance and save 12%.', { minAdvance: 30, auto: true }],
      ['Corporate Partner Rate', 'CORP20', 'Corporate Discount', 'percent', 20, -200, 165, 0, [], 40000, 0, 'Negotiated rate for registered corporate clients.', { guestType: 'Corporate', auto: true }],
      ['VIP Privilege', 'VIP15', 'VIP Guest Discount', 'percent', 15, -200, 165, 0, [], 50000, 0, 'Exclusive privilege for VIP guests.', { vip: true, auto: true }],
      ['Honeymoon Special', 'HONEYMOON', 'Promotional Offer', 'fixed', 5000, -30, 90, 30000, ['Honeymoon Suite'], 5000, 200, 'Flat ৳5,000 off on Honeymoon Suite with complimentary cake.'],
      ['Flat ৳2,000 Off', 'FLAT2000', 'Fixed Amount Discount', 'fixed', 2000, -20, 40, 15000, [], 2000, 300, 'Flat discount on bookings above ৳15,000.'],
      ['Winter Getaway', 'WINTER25', 'Percentage Discount', 'percent', 25, -5, 60, 20000, ['Junior Suite', 'Executive Suite', 'Premium'], 12000, 150, 'Suites & premium rooms at 25% off this winter.'],
      ['Pohela Boishakh Offer', 'BOISHAKH', 'Seasonal Discount', 'percent', 14, -240, -225, 0, [], 8000, 400, 'Bengali New Year offer (expired).'],
      ['Spa & Wellness 20%', 'SPA20', 'Promotional Offer', 'percent', 20, -15, 75, 3000, [], 4000, 200, 'Applicable on spa & wellness services only.', { services: ['Spa & Wellness'], roomsExcluded: true }]
    ];
    DSC.forEach((d, i) => S.discounts.push(Object.assign({ id: 'DS-' + pad(i + 1, 3), name: d[0], code: d[1], type: d[2], kind: d[3], value: d[4], startDate: DU.add(T, d[5]), endDate: DU.add(T, d[6]), minAmount: d[7], categories: d[8], services: [], maxDiscount: d[9], usageLimit: d[10], used: int(3, 60), status: d[6] < 0 ? 'Inactive' : 'Active', description: d[11], minNights: 0, minAdvance: 0, auto: false, guestType: '', vip: false, roomsExcluded: false }, d[12] || {})));

    /* ---------- Suppliers ---------- */
    const SUP = [
      ['Coastal Linen House', 'Linen & Textiles', 'Md. Harun Or Rashid', 'Agrabad C/A, Chattogram'],
      ['Fresh Catch Seafood Co.', 'Seafood', 'Abul Kalam', 'Fishery Ghat, Cox\'s Bazar'],
      ['Agrabad Grocery Wholesale', 'Groceries', 'Shahidul Islam', 'Khatunganj, Chattogram'],
      ['Dhaka Hospitality Supplies', 'Guest Amenities', 'Farhana Yasmin', 'Tejgaon I/A, Dhaka'],
      ['Sparkle Cleaning Solutions', 'Cleaning Supplies', 'Rezaul Karim', 'Mirpur-10, Dhaka'],
      ['Padma Beverage Distributors', 'Beverages', 'Mostafizur Rahman', 'Kolatoli, Cox\'s Bazar'],
      ['Meghna Dairy & Poultry', 'Dairy & Poultry', 'Jalal Ahmed', 'Ramu, Cox\'s Bazar'],
      ['Bengal Electricals & Hardware', 'Electrical & Maintenance', 'Sujon Barua', 'Jubilee Road, Chattogram'],
      ['Sylhet Tea & Coffee Traders', 'Tea & Coffee', 'Nazrul Islam', 'Zindabazar, Sylhet'],
      ['Green Valley Vegetables', 'Vegetables & Fruits', 'Momin Uddin', 'Chakaria, Cox\'s Bazar'],
      ['Chattala Meat Suppliers', 'Meat', 'Kamal Hossain', 'Bahaddarhat, Chattogram']
    ];
    SUP.forEach((s, i) => S.suppliers.push({ id: 'SUP-' + pad(i + 1, 3), name: s[0], category: s[1], contact: s[2], phone: '+8801' + pick(['7', '8', '9', '5']) + digits(8), email: s[0].toLowerCase().replace(/[^a-z]/g, '').slice(0, 14) + '@demo-supplier.com.bd', address: s[3], bin: digits(9) + '-0' + int(101, 109), terms: pick(['Cash on delivery', '15 days credit', '30 days credit', '7 days credit']), status: 'Active', rating: int(3, 5) }));

    /* ---------- Inventory ---------- */
    S.inventoryCategories = ['Linen', 'Guest Amenities', 'Cleaning Supplies', 'Food Ingredients', 'Minibar Products', 'Beverages', 'Maintenance Spares', 'Stationery'];
    const INV = [
      ['Bedsheet — King Size (White)', 'Linen', 'pcs', 420, 120, 1450, 'SUP-001'], ['Bedsheet — Single', 'Linen', 'pcs', 260, 80, 950, 'SUP-001'], ['Pillow (Microfiber)', 'Linen', 'pcs', 310, 100, 850, 'SUP-001'],
      ['Pillow Cover', 'Linen', 'pcs', 540, 150, 280, 'SUP-001'], ['Bath Towel (Premium)', 'Linen', 'pcs', 96, 150, 780, 'SUP-001'], ['Hand Towel', 'Linen', 'pcs', 380, 150, 320, 'SUP-001'],
      ['Bathrobe (Waffle)', 'Linen', 'pcs', 74, 60, 2200, 'SUP-001'], ['Shampoo 30ml', 'Guest Amenities', 'bottle', 1650, 500, 38, 'SUP-004'], ['Body Lotion 30ml', 'Guest Amenities', 'bottle', 1420, 500, 42, 'SUP-004'],
      ['Soap Bar 40g', 'Guest Amenities', 'pcs', 2100, 600, 22, 'SUP-004'], ['Dental Kit', 'Guest Amenities', 'pcs', 340, 400, 30, 'SUP-004'], ['Slippers (Disposable)', 'Guest Amenities', 'pair', 880, 300, 55, 'SUP-004'],
      ['Toilet Roll', 'Cleaning Supplies', 'roll', 1260, 400, 35, 'SUP-005'], ['Floor Cleaner 5L', 'Cleaning Supplies', 'can', 42, 15, 950, 'SUP-005'], ['Glass Cleaner 500ml', 'Cleaning Supplies', 'bottle', 9, 20, 260, 'SUP-005'],
      ['Room Freshener', 'Cleaning Supplies', 'can', 64, 40, 340, 'SUP-005'], ['Chinigura Rice', 'Food Ingredients', 'kg', 260, 100, 145, 'SUP-003'], ['Basmati Rice', 'Food Ingredients', 'kg', 180, 80, 260, 'SUP-003'],
      ['Soybean Oil 5L', 'Food Ingredients', 'can', 34, 20, 870, 'SUP-003'], ['Chicken (Broiler)', 'Food Ingredients', 'kg', 85, 60, 210, 'SUP-007'], ['Beef (Boneless)', 'Food Ingredients', 'kg', 48, 40, 780, 'SUP-011'],
      ['Hilsa Fish', 'Food Ingredients', 'kg', 22, 25, 1600, 'SUP-002'], ['Tiger Prawn', 'Food Ingredients', 'kg', 31, 20, 1350, 'SUP-002'], ['Mineral Water 500ml', 'Minibar Products', 'bottle', 1840, 600, 18, 'SUP-006'],
      ['Soft Drinks 250ml', 'Minibar Products', 'can', 620, 300, 38, 'SUP-006'], ['Mango Juice 250ml', 'Minibar Products', 'pack', 410, 200, 32, 'SUP-006'], ['Potato Chips', 'Minibar Products', 'pack', 180, 200, 45, 'SUP-006'],
      ['Chocolate Bar', 'Minibar Products', 'pcs', 260, 150, 95, 'SUP-006'], ['Coffee Beans (Arabica)', 'Beverages', 'kg', 14, 10, 2400, 'SUP-009'], ['Sylhet Tea (Premium)', 'Beverages', 'kg', 26, 15, 950, 'SUP-009'],
      ['LED Bulb 12W', 'Maintenance Spares', 'pcs', 145, 60, 280, 'SUP-008'], ['AC Filter (Split)', 'Maintenance Spares', 'pcs', 18, 30, 650, 'SUP-008'], ['Key Card (RFID)', 'Stationery', 'pcs', 520, 200, 65, 'SUP-008'],
      ['Guest Folio Paper (A4)', 'Stationery', 'ream', 38, 20, 480, 'SUP-004']
    ];
    INV.forEach((x, i) => S.inventory.push({ id: 'INV-' + pad(i + 1, 3), name: x[0], category: x[1], unit: x[2], qty: x[3], reorderLevel: x[4], purchasePrice: x[5], unitPrice: x[1] === 'Minibar Products' ? Math.round(x[5] * 3.2 / 10) * 10 : x[5], supplierId: x[6], location: x[1] === 'Food Ingredients' ? 'Main Kitchen Store' : (x[1] === 'Minibar Products' ? 'F&B Store' : 'Central Store'), sku: 'GH-' + x[1].slice(0, 3).toUpperCase() + '-' + pad(i + 1, 3) }));

    const winStart = DU.add(T, -30);
    S.meta.liveStart = winStart;
    S.revenueArchive = archive(winStart);

    /* ---------- Bookings timeline ---------- */
    const WIN_END = DU.add(T, 24);
    const blocked = { 'R-114': 'Maintenance', 'R-309': 'Maintenance', 'R-412': 'Out of Service', 'R-507': 'Maintenance', 'R-618': 'Out of Service' };
    if (!S.rooms.find(r => r.id === 'R-618')) { delete blocked['R-618']; blocked['R-611'] = 'Out of Service'; }
    const occ = {}; S.rooms.forEach(r => occ[r.id] = []);
    const overlaps = (rid, a, b) => occ[rid].some(x => a < x[1] && b > x[0]);
    const segs = [];

    // group / corporate multi-room bookings
    const groupPlans = [
      { cat: 'Executive', n: 4, start: -2, nights: 4, type: 'Corporate', src: 'Corporate' },
      { cat: 'Deluxe', n: 3, start: 0, nights: 3, type: 'Group', src: 'Travel Agent' },
      { cat: 'Family Room', n: 2, start: -1, nights: 3, type: 'Group', src: 'Phone' },
      { cat: 'Executive', n: 3, start: 3, nights: 2, type: 'Corporate', src: 'Corporate' },
      { cat: 'Superior Deluxe', n: 2, start: -12, nights: 3, type: 'Corporate', src: 'Corporate' },
      { cat: 'Deluxe', n: 4, start: 6, nights: 2, type: 'Group', src: 'Travel Agent' },
      { cat: 'Connecting Room', n: 2, start: 1, nights: 4, type: 'Group', src: 'WhatsApp' }
    ];
    groupPlans.forEach(gp => {
      const s = DU.add(T, gp.start), e = DU.add(s, gp.nights);
      const cand = S.rooms.filter(r => r.category === gp.cat && !blocked[r.id] && !overlaps(r.id, s, e)).slice(0, gp.n);
      if (cand.length < 2) return;
      cand.forEach(r => occ[r.id].push([s, e]));
      segs.push({ rooms: cand.map(r => r.id), start: s, end: e, group: gp });
    });

    S.rooms.forEach(r => {
      if (blocked[r.id]) {
        // a past stay that ended before maintenance began
        const e = DU.add(T, -int(4, 9)), s = DU.add(e, -int(2, 3)); occ[r.id].push([s, e]); segs.push({ rooms: [r.id], start: s, end: e });
        return;
      }
      const premium = ['Presidential Suite'].includes(r.category);
      let cur = DU.add(winStart, -int(0, 4));
      let guard = 0;
      while (cur < WIN_END && guard++ < 60) {
        const ahead = DU.diff(T, cur);
        let gap = wpick([[0, 30], [1, 26], [2, 16], [3, 10], [4, 6], [6, 3]]);
        if (premium) gap += int(1, 5);
        if (ahead > 0) gap += int(0, Math.ceil(ahead / 2.2)) + (ahead > 8 ? int(0, 3) : 0);
        const start = DU.add(cur, gap);
        const nights = wpick([[1, 18], [2, 30], [3, 26], [4, 12], [5, 7], [6, 3], [7, 4]]);
        let end = DU.add(start, nights);
        if (start >= WIN_END) break;
        // avoid group intervals
        const clash = occ[r.id].find(x => start < x[1] && end > x[0]);
        if (clash) { cur = clash[1]; continue; }
        if (end > winStart) { occ[r.id].push([start, end]); segs.push({ rooms: [r.id], start, end }); }
        cur = end;
      }
    });
    segs.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);

    // Determine status per segment (per room in-house rules)
    const roomById = Object.fromEntries(S.rooms.map(r => [r.id, r]));
    const inHouseRoom = {}; // roomId -> booking already checked-in covering today
    seq.booking = 10000;
    const mkBooking = (sg) => {
      const g0 = sg.group;
      let guest = nextGuest();
      if (g0) { const pool = S.guests.filter(g => g.type === g0.type && !g.blacklisted); guest = pick(pool); }
      const nights = DU.diff(sg.start, sg.end);
      let status;
      if (sg.end < T) status = chance(0.035) ? 'No-show' : 'Checked-out';
      else if (sg.end === T) status = chance(0.32) ? 'Checked-out' : 'Checked-in';
      else if (sg.start < T) status = 'Checked-in';
      else if (sg.start === T) status = chance(0.5) ? 'Checked-in' : 'Confirmed';
      else status = chance(0.82) ? 'Confirmed' : 'Pending';
      if (status === 'Checked-in' && sg.rooms.some(rid => inHouseRoom[rid])) status = sg.start === T ? 'Confirmed' : status;
      if (status === 'Checked-in') sg.rooms.forEach(rid => inHouseRoom[rid] = true);

      const lead = status === 'Checked-in' || status === 'Checked-out' || status === 'No-show' ? int(0, 25) : int(0, 20);
      const bookingDate = DU.add(sg.start, -lead) > T ? T : DU.add(sg.start, -lead);
      const src = g0 ? g0.src : (guest.type === 'Corporate' ? wpick([['Corporate', 60], ['Phone', 20], ['Website', 20]]) : wpick([['Walk-in', 12], ['Website', 14], ['Phone', 11], ['Facebook', 9], ['WhatsApp', 8], ['Booking.com', 18], ['Agoda', 12], ['Travel Agent', 9], ['Other OTA', 4]]));
      const firstRoom = roomById[sg.rooms[0]];
      const adults = Math.max(1, Math.min(firstRoom.adults, int(1, firstRoom.adults))) * sg.rooms.length;
      const children = chance(0.3) ? int(0, firstRoom.children) : 0;
      const b = {
        id: 'BK-' + next('booking', 10000), bookingDate, createdAt: bookingDate + 'T' + time(8, 22), guestId: guest.id,
        adults, children, rooms: sg.rooms.map(rid => ({ roomId: rid, rate: roomById[rid].basePrice, extraBeds: 0 })),
        checkIn: sg.start, checkInTime: S.settings.checkInTime, checkOut: sg.end, checkOutTime: S.settings.checkOutTime,
        source: src, status, staffId: pick(frontStaff), specialRequests: chance(0.25) ? pick(['Sea-facing room please', 'Honeymoon decoration', 'Airport pickup at 11:30 AM', 'Late arrival around 10 PM', 'Extra pillows', 'Birthday cake arrangement', 'Ground-floor access for elderly parent', 'Halal meals only', 'Need baby cot']) : '',
        notes: g0 ? (g0.type === 'Corporate' ? guest.company + ' — company paid, billing to corporate account.' : 'Group booking — rooming list on file.') : '',
        discount: null, adjustment: 0, adjustmentReason: '', extraGuestCharge: 0, charges: [], additionalGuests: [],
        idVerified: ['Checked-in', 'Checked-out'].includes(status), idType: guest.nid ? 'NID' : 'Passport', agreement: ['Checked-in', 'Checked-out'].includes(status),
        checkedInAt: ['Checked-in', 'Checked-out'].includes(status) ? sg.start + 'T' + time(13, 21) : null,
        checkedOutAt: status === 'Checked-out' ? sg.end + 'T' + time(9, 12) : null, cancelledAt: null, cancelReason: '', cancellationFee: 0, invoiceNo: null, groupName: g0 ? guest.company : ''
      };
      if (b.checkedInAt && b.checkedInAt > DU.now() && sg.start === T) b.checkedInAt = T + 'T' + DU.nowParts().time;
      if (b.checkedOutAt && sg.end === T && b.checkedOutAt > DU.now()) b.checkedOutAt = T + 'T' + DU.nowParts().time;
      // discounts
      if (guest.type === 'Corporate' && chance(0.6)) b.discount = discRef('CORP20');
      else if (guest.vip && chance(0.7)) b.discount = discRef('VIP15');
      else if (nights >= 5 && chance(0.8)) b.discount = discRef('LONGSTAY15');
      else if (chance(0.08)) b.discount = discRef(pick(['WELCOME10', 'FLAT2000', 'VICTORY16']));
      if (b.discount && b.discount.code === 'VICTORY16' && bookingDate < DU.add(T, -10)) b.discount = null;
      // extra guest
      if (adults > firstRoom.adults * sg.rooms.length) b.extraGuestCharge = (adults - firstRoom.adults * sg.rooms.length) * firstRoom.extraPersonCharge * nights;
      if (status === 'No-show') { b.idVerified = false; b.cancellationFee = b.rooms.reduce((s, r) => s + r.rate, 0); }
      return b;
    };
    function discRef(code) { const d = S.discounts.find(x => x.code === code); return d ? { id: d.id, code: d.code, name: d.name, kind: d.kind, value: d.value, max: d.maxDiscount, categories: d.categories.slice(), roomsExcluded: !!d.roomsExcluded, services: (d.services || []).slice() } : null; }

    segs.forEach(sg => S.bookings.push(mkBooking(sg)));

    // A few cancellations (do not occupy rooms)
    for (let i = 0; i < 9; i++) {
      const r = pick(S.rooms.filter(x => !blocked[x.id]));
      const s = DU.add(T, int(-25, 18)), e = DU.add(s, int(1, 4));
      const b = mkBooking({ rooms: [r.id], start: s, end: e });
      b.status = 'Cancelled'; b.cancelledAt = DU.add(b.bookingDate, int(0, 3)) > T ? T + 'T10:15' : DU.add(b.bookingDate, int(0, 3)) + 'T' + time(9, 20);
      if (b.cancelledAt.slice(0, 10) < b.bookingDate) b.cancelledAt = b.bookingDate + 'T18:00';
      b.cancelReason = pick(['Change of travel plans', 'Flight cancelled', 'Found alternative accommodation', 'Family emergency', 'Duplicate booking', 'Visa not approved']);
      b.idVerified = false; b.agreement = false; b.checkedInAt = null; b.checkedOutAt = null; b.discount = null;
      b.cancellationFee = chance(0.4) ? r.basePrice : 0;
      S.bookings.push(b);
    }

    // Charges for in-house / departed guests
    const svc = n => S.services.find(s => s.name === n);
    const mitems = S.menuItems;
    seq.order = 5000; seq.charge = 0;
    S.bookings.forEach(b => {
      if (!['Checked-in', 'Checked-out'].includes(b.status)) return;
      const nights = DU.diff(b.checkIn, b.checkOut);
      const lastDay = b.status === 'Checked-in' ? (b.checkOut > T ? T : b.checkOut) : b.checkOut;
      const span = Math.max(0, DU.diff(b.checkIn, lastDay));
      const nCharges = int(0, Math.min(5, nights + 1));
      for (let k = 0; k < nCharges; k++) {
        const d = DU.add(b.checkIn, int(0, Math.max(0, span - (b.status === 'Checked-out' ? 1 : 0))));
        const kind = wpick([['rest', 40], ['laundry', 18], ['minibar', 16], ['spa', 8], ['pickup', 10], ['tour', 6], ['bed', 4]]);
        let ch;
        if (kind === 'rest') {
          const items = []; const n = int(1, 4);
          for (let z = 0; z < n; z++) { const m = pick(mitems); const ex = items.find(x => x.itemId === m.id); if (ex) ex.qty++; else items.push({ itemId: m.id, name: m.name, qty: int(1, 2), price: m.price }); }
          const amt = items.reduce((s, x) => s + x.qty * x.price, 0);
          const oid = 'ORD-' + next('order', 5000);
          const roomNo = roomById[b.rooms[0].roomId].number;
          const rs = chance(0.5);
          S.orders.push({ id: oid, date: d + 'T' + time(12, 22), type: rs ? 'Room Service' : 'Dine-in', tableId: rs ? null : pick(S.tables).id, bookingId: b.id, roomNumber: roomNo, guestName: '', items, status: 'Served', billing: 'Room Folio', paymentMethod: '', subtotal: amt, notes: '', waiter: 'EMP-013' });
          ch = { category: rs ? 'Room Service' : 'Restaurant', description: (rs ? 'Room service' : 'Horizon Restaurant') + ' — ' + oid, qty: 1, rate: amt, ref: oid };
        } else if (kind === 'laundry') { const q = int(3, 12); ch = { category: 'Laundry', description: 'Laundry (per piece)', qty: q, rate: 90, ref: svc('Laundry (per piece)').id }; }
        else if (kind === 'minibar') { const q = int(1, 6); ch = { category: 'Minibar', description: 'Minibar consumption', qty: q, rate: 250, ref: svc('Minibar Consumption').id }; }
        else if (kind === 'spa') { ch = { category: 'Spa & Wellness', description: 'Signature Spa Therapy', qty: 1, rate: 4500, ref: svc('Signature Spa Therapy').id }; }
        else if (kind === 'pickup') { ch = { category: 'Transport', description: 'Airport Pickup', qty: 1, rate: 1500, ref: svc('Airport Pickup').id }; }
        else if (kind === 'tour') { const q = Math.max(1, Math.min(b.adults, 3)); ch = { category: 'Tour', description: 'Inani & Himchari Tour', qty: q, rate: 2800, ref: svc('Inani & Himchari Tour').id }; }
        else { ch = { category: 'Extra Bed', description: 'Extra Bed', qty: nights, rate: 2000, ref: svc('Extra Bed').id }; }
        ch.id = 'CH-' + next('charge', 0); ch.date = d; ch.amount = ch.qty * ch.rate; ch.postedBy = pick(frontStaff);
        b.charges.push(ch);
      }
    });

    // Live kitchen orders today
    const inHouse = S.bookings.filter(b => b.status === 'Checked-in');
    const liveStatuses = ['Pending', 'Pending', 'Preparing', 'Preparing', 'Preparing', 'Ready', 'Ready', 'Served'];
    liveStatuses.forEach((st, i) => {
      const items = []; const n = int(1, 3);
      for (let z = 0; z < n; z++) { const m = pick(mitems); if (!items.find(x => x.itemId === m.id)) items.push({ itemId: m.id, name: m.name, qty: int(1, 3), price: m.price }); }
      const rs = i % 3 === 0; const b = rs ? pick(inHouse) : null;
      const tb = rs ? null : S.tables[i % S.tables.length];
      if (tb && st !== 'Served') tb.status = 'Occupied';
      const nowT = DU.nowParts().time; let hh = Math.max(7, Number(nowT.slice(0, 2)) - (i < 2 ? 0 : 1));
      S.orders.push({ id: 'ORD-' + next('order', 5000), date: T + 'T' + pad(Math.min(hh, 23), 2) + ':' + pad(int(0, 50), 2), type: rs ? 'Room Service' : 'Dine-in', tableId: tb ? tb.id : null, bookingId: b ? b.id : null, roomNumber: b ? roomById[b.rooms[0].roomId].number : '', guestName: rs ? '' : pick(['Walk-in diner', 'Mr. Habib & family', 'Table guest', 'Ms. Lamia']), items, status: st, billing: rs ? 'Room Folio (on serve)' : 'Unpaid', paymentMethod: '', subtotal: items.reduce((s, x) => s + x.qty * x.price, 0), notes: chance(0.3) ? pick(['Less spicy', 'No onion', 'Extra gravy', 'Serve quickly']) : '', waiter: 'EMP-013' });
    });
    S.tables[10].status = 'Reserved';
    // Walk-in paid restaurant orders (last week)
    for (let i = 0; i < 26; i++) {
      const items = []; const n = int(1, 4);
      for (let z = 0; z < n; z++) { const m = pick(mitems); if (!items.find(x => x.itemId === m.id)) items.push({ itemId: m.id, name: m.name, qty: int(1, 3), price: m.price }); }
      const d = DU.add(T, -int(1, 28));
      S.orders.push({ id: 'ORD-' + next('order', 5000), date: d + 'T' + time(12, 22), type: chance(0.8) ? 'Dine-in' : 'Takeaway', tableId: pick(S.tables).id, bookingId: null, roomNumber: '', guestName: 'Walk-in diner', items, status: 'Served', billing: 'Paid', paymentMethod: pick(['Cash', 'Cash', 'bKash', 'Visa', 'Mastercard', 'Nagad']), subtotal: items.reduce((s, x) => s + x.qty * x.price, 0), notes: '', waiter: 'EMP-013' });
    }

    // Room statuses
    S.rooms.forEach(r => {
      if (blocked[r.id]) { r.status = blocked[r.id]; r.hkStatus = 'Dirty'; return; }
      const bs = S.bookings.filter(b => b.rooms.some(x => x.roomId === r.id));
      if (bs.some(b => b.status === 'Checked-in')) { r.status = 'Occupied'; r.hkStatus = chance(0.6) ? 'Clean' : 'Dirty'; return; }
      if (bs.some(b => b.status === 'Confirmed' && b.checkIn === T) || bs.some(b => b.status === 'Pending' && b.checkIn === T)) { r.status = 'Reserved'; r.hkStatus = 'Inspected'; return; }
      if (bs.some(b => b.status === 'Checked-out' && b.checkOut === T)) { r.status = chance(0.6) ? 'Dirty' : 'Cleaning'; r.hkStatus = r.status; return; }
      if (bs.some(b => b.status === 'Checked-out' && b.checkOut === DU.add(T, -1)) && chance(0.25)) { r.status = 'Dirty'; r.hkStatus = 'Dirty'; return; }
      r.status = 'Available'; r.hkStatus = chance(0.85) ? 'Inspected' : 'Clean';
    });

    // Payments
    seq.payment = 70000; seq.receipt = 30000; seq.invoice = 0;
    const methodW = [['Cash', 30], ['bKash', 18], ['Nagad', 8], ['Rocket', 3], ['Visa', 14], ['Mastercard', 10], ['American Express', 3], ['Bank Transfer', 6], ['POS Terminal', 5], ['Online Payment Gateway', 3]];
    const trx = m => m === 'Cash' ? '' : (['bKash', 'Nagad', 'Rocket'].includes(m) ? alnum(10) : (m === 'Bank Transfer' ? 'TT' + digits(10) : (m === 'Online Payment Gateway' ? 'SSL' + digits(12) : 'AUTH-' + digits(6))));
    const addPay = (b, amount, type, dateTime, method) => {
      if (amount <= 0) return;
      const m = method || wpick(methodW);
      S.payments.push({ id: 'TXN-' + next('payment', 70000), receiptNo: 'MR-' + next('receipt', 30000), date: dateTime, bookingId: b.id, guestId: b.guestId, amount: Math.round(amount), method: m, type, reference: trx(m), status: 'Success', staffId: b.staffId, note: '' });
    };
    const E = window.Engine;
    S.bookings.sort((a, b) => a.createdAt < b.createdAt ? -1 : 1);
    S.bookings.forEach(b => {
      const tot = E.calc(b, S).grandTotal;
      const corp = b.source === 'Corporate';
      if (b.status === 'Cancelled') { if (b.cancellationFee > 0) addPay(b, b.cancellationFee, 'Advance', b.createdAt); return; }
      if (b.status === 'No-show') { addPay(b, b.cancellationFee, 'Advance', b.createdAt); return; }
      let paid = 0;
      if (chance(corp ? 0.3 : 0.62)) { const adv = Math.round(tot * (0.2 + rnd() * 0.3) / 500) * 500; if (adv > 0) { addPay(b, adv, 'Advance', b.createdAt); paid += adv; } }
      if (b.status === 'Checked-out') {
        const rest = tot - paid;
        const leaveDue = chance(0.06);
        if (leaveDue) addPay(b, Math.round(rest * 0.6), 'Partial', b.checkedOutAt, corp ? 'Bank Transfer' : null);
        else if (rest > 0) addPay(b, rest, paid > 0 ? 'Full' : 'Full', b.checkedOutAt, corp ? 'Bank Transfer' : null);
        b.invoiceNo = 'INV-' + b.checkOut.slice(0, 4) + '-' + pad(next('invoice', 0), 5);
      } else if (b.status === 'Checked-in') {
        if (paid === 0 && chance(0.55)) { const adv = Math.round(tot * (0.3 + rnd() * 0.4) / 500) * 500; addPay(b, adv, 'Advance', b.checkedInAt); }
        if (chance(0.15)) addPay(b, Math.round(tot * 0.2 / 100) * 100, 'Partial', DU.add(b.checkIn, 1) <= T ? DU.add(b.checkIn, 1) + 'T' + time(10, 20) : b.checkedInAt);
      }
    });
    // Refund example
    const refundB = S.bookings.find(b => b.status === 'Cancelled' && S.payments.some(p => p.bookingId === b.id));
    if (refundB) { const p = S.payments.find(x => x.bookingId === refundB.id); S.payments.push({ id: 'TXN-' + next('payment', 70000), receiptNo: 'RF-' + next('receipt', 30000), date: refundB.cancelledAt, bookingId: refundB.id, guestId: refundB.guestId, amount: Math.round(p.amount * 0.5), method: p.method, type: 'Refund', reference: trx(p.method), status: 'Success', staffId: 'EMP-006', note: '50% refund as per cancellation policy' }); }
    // failed attempt example
    const fb = S.bookings.find(b => b.status === 'Checked-in');
    if (fb) S.payments.push({ id: 'TXN-' + next('payment', 70000), receiptNo: '', date: fb.checkedInAt, bookingId: fb.id, guestId: fb.guestId, amount: 5000, method: 'Visa', type: 'Advance', reference: 'DECLINED-51', status: 'Failed', staffId: fb.staffId, note: 'Card declined — insufficient funds (simulated)' });
    S.payments.sort((a, b) => a.date < b.date ? -1 : 1);

    // Housekeeping tasks
    seq.hk = 900;
    S.rooms.filter(r => ['Dirty', 'Cleaning'].includes(r.status)).forEach((r, i) => {
      S.hkTasks.push({ id: 'HK-' + next('hk', 900), roomId: r.id, type: 'Checkout Cleaning', priority: i % 3 === 0 ? 'High' : 'Medium', status: r.status, assignedTo: r.status === 'Cleaning' ? pick(hkStaff) : (chance(0.5) ? pick(hkStaff) : ''), createdAt: T + 'T' + time(9, 12), startedAt: r.status === 'Cleaning' ? T + 'T' + time(11, 13) : null, completedAt: null, inspectedAt: null, inspectedBy: '', checklist: r.status === 'Cleaning' ? C.HK_CHECKLIST.slice(0, int(2, 6)) : [], notes: '' });
    });
    S.rooms.filter(r => r.status === 'Occupied' && r.hkStatus === 'Dirty').slice(0, 8).forEach(r => {
      S.hkTasks.push({ id: 'HK-' + next('hk', 900), roomId: r.id, type: 'Stayover Service', priority: 'Low', status: 'Dirty', assignedTo: pick(hkStaff), createdAt: T + 'T08:00', startedAt: null, completedAt: null, inspectedAt: null, inspectedBy: '', checklist: [], notes: 'Guest requested service after 2 PM' });
    });
    for (let i = 0; i < 34; i++) {
      const r = pick(S.rooms); const d = DU.add(T, -int(1, 12));
      S.hkTasks.push({ id: 'HK-' + next('hk', 900), roomId: r.id, type: pick(['Checkout Cleaning', 'Checkout Cleaning', 'Stayover Service', 'Deep Cleaning', 'Turndown Service']), priority: pick(['Low', 'Medium', 'High']), status: 'Inspected', assignedTo: pick(hkStaff), createdAt: d + 'T' + time(8, 11), startedAt: d + 'T' + time(11, 12), completedAt: d + 'T' + time(12, 14), inspectedAt: d + 'T' + time(14, 16), inspectedBy: 'EMP-011', checklist: C.HK_CHECKLIST.slice(), notes: '' });
    }

    // Maintenance
    seq.mt = 400;
    const MT = [
      ['R-114', 'AC not cooling — compressor fault', 'AC / HVAC', 'High', 'In Progress', 18500, 'EMP-016', -1, 1],
      ['R-309', 'Bathroom leakage & ceiling seepage', 'Plumbing', 'High', 'Open', 12000, 'EMP-016', 0, 2],
      ['R-412', 'Room renovation — flooring & repainting', 'Civil / Structural', 'Medium', 'In Progress', 145000, 'EMP-014', -6, 8],
      ['R-507', 'Jacuzzi motor replacement', 'Plumbing', 'Medium', 'On Hold', 32000, 'EMP-016', -2, 3],
      [blocked['R-618'] ? 'R-618' : 'R-611', 'Balcony glass door cracked — safety hazard', 'Civil / Structural', 'Critical', 'Open', 26000, 'EMP-014', 0, 4],
      [null, 'Standby generator 500 kVA — quarterly service', 'Electrical', 'Medium', 'Open', 38000, 'EMP-015', -1, 5, 'Diesel Generator (Basement)'],
      [null, 'Passenger lift #2 door sensor intermittent', 'Lift / Elevator', 'High', 'In Progress', 9500, 'EMP-014', 0, 1, 'Passenger Lift #2'],
      [null, 'Kitchen exhaust hood cleaning', 'Kitchen Equipment', 'Low', 'Open', 7000, 'EMP-016', -2, 6, 'Main Kitchen Exhaust'],
      ['R-216', 'TV remote not working', 'Electronics', 'Low', 'Completed', 600, 'EMP-015', -3, -2],
      ['R-604', 'Wi-Fi access point offline', 'IT / Network', 'Medium', 'Completed', 4500, 'EMP-015', -5, -4],
      ['R-118', 'Door lock battery replacement', 'Electrical', 'Low', 'Completed', 350, 'EMP-015', -6, -6],
      [null, 'Swimming pool pump overhaul', 'Plumbing', 'High', 'Completed', 28000, 'EMP-016', -14, -9, 'Infinity Pool Pump Room'],
      ['R-305', 'Wardrobe hinge broken', 'Furniture', 'Low', 'Completed', 900, 'EMP-014', -8, -7],
      ['R-702', 'Chandelier bulbs replacement', 'Electrical', 'Low', 'Completed', 2400, 'EMP-015', -10, -10]
    ];
    MT.forEach(m => {
      const done = m[4] === 'Completed';
      S.maintenance.push({ id: 'MT-' + next('mt', 400), roomId: m[0], equipment: m[9] || '', title: m[1], category: m[2], priority: m[3], status: m[4], estimatedCost: m[5], actualCost: done ? Math.round(m[5] * (0.85 + rnd() * 0.3)) : 0, technicianId: m[6], reportedAt: DU.add(T, m[7]) + 'T' + time(8, 18), dueDate: DU.add(T, m[8]), completedAt: done ? DU.add(T, m[8]) + 'T' + time(12, 18) : null, outOfService: !!(m[0] && blocked[m[0]]), reportedBy: pick(['EMP-011', 'EMP-003', 'EMP-007']), description: '', notes: '' });
    });

    // Purchases & stock moves
    seq.po = 2200; seq.move = 0;
    for (let i = 0; i < 14; i++) {
      const sup = S.suppliers[i % S.suppliers.length];
      const its = S.inventory.filter(x => x.supplierId === sup.id);
      if (!its.length) continue;
      const items = its.slice(0, int(1, Math.min(4, its.length))).map(x => ({ itemId: x.id, name: x.name, qty: int(10, 120), price: x.purchasePrice }));
      const total = items.reduce((s, x) => s + x.qty * x.price, 0);
      const d = DU.add(T, -int(1, 40));
      const status = i < 3 ? (i === 0 ? 'Ordered' : 'Draft') : (i === 13 ? 'Cancelled' : 'Received');
      const paid = status === 'Received' ? (chance(0.6) ? total : (chance(0.5) ? Math.round(total * 0.5) : 0)) : 0;
      S.purchases.push({ id: 'PO-' + next('po', 2200), supplierId: sup.id, date: d, expectedDate: DU.add(d, 3), items, total, paid, status, invoiceNo: status === 'Received' ? 'SI-' + digits(6) : '', notes: '' });
      if (status === 'Received') items.forEach(x => S.stockMoves.push({ id: 'SM-' + next('move', 0), itemId: x.itemId, date: DU.add(d, 2) + 'T' + time(10, 16), type: 'In', qty: x.qty, ref: 'PO-' + seq.po, note: 'Purchase received', by: 'EMP-006' }));
    }
    for (let i = 0; i < 40; i++) {
      const it = pick(S.inventory);
      S.stockMoves.push({ id: 'SM-' + next('move', 0), itemId: it.id, date: DU.add(T, -int(0, 20)) + 'T' + time(8, 20), type: chance(0.85) ? 'Out' : 'Adjustment', qty: chance(0.85) ? int(2, 40) : -int(1, 5), ref: '', note: pick(['Issued to housekeeping', 'Issued to kitchen', 'Minibar replenishment', 'Damaged / write-off', 'Floor store transfer']), by: pick(['EMP-007', 'EMP-012', 'EMP-011']) });
    }
    S.stockMoves.sort((a, b) => a.date < b.date ? -1 : 1);

    // Notifications
    const nowS = DU.now();
    S.notifications = [
      { id: 'N1', icon: 'bi-box-arrow-in-right', tone: 'teal', text: 'Arrivals expected today are awaiting check-in at the front desk.', time: nowS, read: false, link: 'frontdesk' },
      { id: 'N2', icon: 'bi-exclamation-triangle', tone: 'red', text: 'Critical maintenance: balcony glass door cracked (safety hazard).', time: DU.add(T, 0) + 'T09:20', read: false, link: 'maintenance' },
      { id: 'N3', icon: 'bi-box-seam', tone: 'amber', text: 'Low stock alert: Bath Towel, Glass Cleaner, Hilsa Fish and 4 more items.', time: DU.add(T, 0) + 'T08:05', read: false, link: 'inventory' },
      { id: 'N4', icon: 'bi-globe2', tone: 'blue', text: 'New Booking.com reservation received for Deluxe room.', time: DU.add(T, -1) + 'T21:40', read: true, link: 'bookings' },
      { id: 'N5', icon: 'bi-cash-coin', tone: 'green', text: 'Corporate payment received via bank transfer — Meghna Textiles Ltd.', time: DU.add(T, -1) + 'T16:10', read: true, link: 'payments' },
      { id: 'N6', icon: 'bi-stars', tone: 'gold', text: 'VIP arrival tomorrow — please prepare welcome amenities.', time: DU.add(T, -1) + 'T11:00', read: true, link: 'frontdesk' }
    ];
    S.activity = [
      { time: nowS, user: 'System', text: 'Night audit completed for ' + DU.add(T, -1) + '.', icon: 'bi-moon-stars' }
    ];
    return S;
  }

  window.HMSData = { C, generate, archive, DU };
  window.C = C;
})();
