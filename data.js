// ==========================================================================
// MESSFINDER - DEMO SEED DATA (Clearly labelled DEMO DATA)
// 8 College Messes, 3 NGOs, Surplus Listings, Waste Logs, Polls & Bookings.
// Uses small compressed Unsplash URLs for fast loading on mobile data.
// ==========================================================================

function _todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function _yesterdayISO() {
  const d = new Date(Date.now() - 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function _nowTimeMinus(minutes) {
  return new Date(Date.now() - minutes * 60000).toISOString();
}

function _nowTimePlus(minutes) {
  return new Date(Date.now() + minutes * 60000).toISOString();
}

function _hhmmNowMinus(minutes) {
  const d = new Date(Date.now() - minutes * 60000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const ALLERGEN_OPTIONS = [
  { id: "peanuts", label: "Peanuts", icon: "🥜" },
  { id: "tree-nuts", label: "Tree Nuts", icon: "🌰" },
  { id: "dairy", label: "Dairy", icon: "🥛" },
  { id: "gluten", label: "Gluten", icon: "🌾" },
  { id: "soy", label: "Soy", icon: "🫘" },
  { id: "egg", label: "Egg", icon: "🥚" },
  { id: "jain", label: "Jain Option", icon: "🕊️" }
];

const INITIAL_MESSES = [
  {
    id: "mess-01",
    isDemo: true,
    name: "Annapurna Pure Veg Mess",
    tagline: "Homely satvik meals with unlimited dal & rice",
    category: "veg",
    serviceModes: ["dine-in", "takeaway", "delivery"],
    deliveryFee: 15,
    deliveryTimeMin: 25,
    takeawayPrepMin: 10,
    rating: 4.8,
    reviewCount: 2,
    hygieneRating: 4.9,
    distanceKm: 0.3,
    address: "Shanti Nagar Lane 2, 200m from College Back Gate, Pune",
    landmark: "College Back Gate",
    collegeArea: "coep",
    mapCoords: "18.5293,73.8565",
    contactPhone: "+919822014589",
    ownerId: "owner-01",
    ownerName: "Ramchandra Joshi",
    description: "Pure satvik home-style meals cooked with less oil and fresh vegetables. Popular with hostel students.",
    coverImage: "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=480&q=65",
    facilities: ["Pure Veg Kitchen", "RO Water", "Unlimited Dal & Rice", "Steel Thalis", "Tiffin Service"],
    dietTags: ["jain", "dairy", "gluten"],
    fssaiNumber: "11524998000123",
    fssaiStatus: "verified", // "owner-provided" | "verified"
    fssaiCheckedAt: _yesterdayISO(),
    kitchenPhotos: [
      { url: "https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=480&q=60", date: _yesterdayISO(), note: "Daily cleaned steel prep area" }
    ],
    timings: {
      open: "07:00",
      close: "23:00",
      breakfast: { start: "07:30", end: "10:00" },
      lunch: { start: "12:00", end: "15:00" },
      snacks: { start: "16:30", end: "18:30" },
      dinner: { start: "19:30", end: "22:30" },
      weeklyHoliday: "None",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "quick", // "quick" | "queue"
      minutes: 5,
      queueCount: 4,
      avgMinPerPerson: 1.5,
      updatedAt: _nowTimeMinus(8)
    },
    attendanceCutoff: {
      breakfast: "21:00",
      lunch: "10:30",
      snacks: "15:00",
      dinner: "17:30"
    },
    pauseRules: {
      allowed: true,
      deadlineHoursBefore: 4,
      benefit: "extra-days", // "extra-days" | "credit"
      note: "Mark away days before 4 hrs. Extra days added at month end."
    },
    pricing: { perPlate: 70, breakfast: 40, lunch: 70, dinner: 70, weekly: 750, monthly: 3100 },
    offers: [{ code: "STUDENT10", desc: "10% off first month plan" }],
    profileVisits: 412,
    mealPhotos: {
      breakfast: { url: "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=480&q=65", date: _todayISO(), time: "08:05" },
      lunch: { url: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=480&q=65", date: _todayISO(), time: "12:12" },
      snacks: null,
      dinner: null
    },
    menuLastUpdated: _nowTimeMinus(25),
    menu: {
      breakfast: [
        { id: "m1-b1", name: "Indori Poha", desc: "With sev, peanuts & lemon", price: 40, veg: true, available: true, servingWeight: 200, unit: "g", indbCode: "BFP044", qtyPrepared: 12000, qtyRemaining: 4200, extraHelping: "unavailable", extraSabjiFree: false, extraSabjiNote: "", allergens: ["peanuts"], jain: true },
        { id: "m1-b2", name: "Masala Chai", desc: "Ginger cardamom tea", price: 15, veg: true, available: true, servingWeight: 150, unit: "ml", mlDensity: 1.0, indbCode: "ASC001", qtyPrepared: 9000, qtyRemaining: 3000, extraHelping: "unavailable", extraSabjiFree: false, extraSabjiNote: "", allergens: ["dairy"], jain: true }
      ],
      lunch: [
        { id: "m1-l1", name: "Steamed Rice", desc: "Fluffy Indrayani rice", price: 25, veg: true, available: true, servingWeight: 200, unit: "g", indbCode: "ASC113", qtyPrepared: 20000, qtyRemaining: 9000, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "Free refill", allergens: [], jain: true },
        { id: "m1-l2", name: "Gujarati Dal", desc: "Sweet-tangy yellow dal", price: 25, veg: true, available: true, servingWeight: 150, unit: "ml", mlDensity: 1.02, indbCode: "ASC151", qtyPrepared: 15000, qtyRemaining: 6300, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "Free refill bowl", allergens: ["peanuts"], jain: true },
        { id: "m1-l3", name: "Wheat Chapati", desc: "Soft phulkas with ghee", price: 20, veg: true, available: true, servingWeight: 3, unit: "pcs", gramsPerPiece: 36, indbCode: "ASC096", qtyPrepared: 300, qtyRemaining: 126, extraHelping: "paid", extraSabjiFree: false, extraSabjiNote: "₹8/extra chapati", allergens: ["gluten", "dairy"], jain: true },
        { id: "m1-l4", name: "Paneer Makhani", desc: "Creamy mild tomato gravy", price: 70, veg: true, available: true, servingWeight: 180, unit: "g", indbCode: "ASC222", qtyPrepared: 10800, qtyRemaining: 3600, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "1 extra bowl free", allergens: ["dairy", "tree-nuts"], jain: true }
      ],
      snacks: [
        { id: "m1-s1", name: "Sabudana Khichdi", desc: "Served with fresh curd", price: 45, veg: true, available: true, servingWeight: 180, unit: "g", indbCode: null, qtyPrepared: 7200, qtyRemaining: 5400, extraHelping: "unavailable", extraSabjiFree: false, extraSabjiNote: "", allergens: ["peanuts", "dairy"], jain: true }
      ],
      dinner: [
        { id: "m1-d1", name: "Dal Khichdi", desc: "Light moong dal khichdi", price: 60, veg: true, available: true, servingWeight: 250, unit: "g", indbCode: "BFP144", qtyPrepared: 15000, qtyRemaining: 12500, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "Free extra kadhi", allergens: ["dairy"], jain: true },
        { id: "m1-d2", name: "Aloo Gobi & Roti", desc: "3 chapatis + dry sabzi", price: 70, veg: true, available: true, servingWeight: 3, unit: "pcs", indbCode: null, qtyPrepared: 240, qtyRemaining: 210, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "1 extra sabji free", allergens: ["gluten"], jain: false }
      ]
    },
    yesterdayMenu: {
      breakfast: [{ id: "y-b1", name: "Rava Upma", desc: "Hot semolina upma", price: 35, veg: true, available: true, servingWeight: 200, unit: "g", indbCode: "BFP039", qtyPrepared: 8000, qtyRemaining: 8000, extraHelping: "unavailable", allergens: ["gluten", "peanuts"], jain: true }],
      lunch: [{ id: "y-l1", name: "Chana Masala Thali", desc: "3 chapatis, rice, dal & chana", price: 70, veg: true, available: true, servingWeight: 250, unit: "g", qtyPrepared: 15000, qtyRemaining: 15000, allergens: ["gluten"], jain: true }],
      snacks: [{ id: "y-s1", name: "Batata Vada", desc: "2 hot vadas with chutney", price: 30, veg: true, available: true, servingWeight: 2, unit: "pcs", qtyPrepared: 100, qtyRemaining: 100, allergens: ["gluten"], jain: false }],
      dinner: [{ id: "y-d1", name: "Bhindi Fry Thali", desc: "3 chapatis, dal, rice", price: 70, veg: true, available: true, servingWeight: 3, unit: "pcs", qtyPrepared: 180, qtyRemaining: 180, allergens: ["gluten"], jain: true }]
    },
    reviews: [
      { id: "rev-01", studentId: "student-01", studentName: "Aditya D.", date: _yesterdayISO(), taste: 5, quantity: 5, hygiene: 5, service: 5, value: 5, rating: 5.0, comment: "Homely dal and soft chapatis. Very clean hall.", ownerReply: "Thank you Aditya! Happy to serve fresh food." },
      { id: "rev-02", studentId: "student-02", studentName: "Sneha K.", date: _yesterdayISO(), taste: 4.5, quantity: 4.5, hygiene: 5, service: 4.5, value: 4.5, rating: 4.6, comment: "Jain options are easy to ask for and steel plates are spotless.", ownerReply: "" }
    ]
  },
  {
    id: "mess-02",
    isDemo: true,
    name: "Royal Feast Punjabi Rasoi",
    tagline: "Rich North Indian curries, rotis & chicken specials",
    category: "both",
    serviceModes: ["dine-in", "takeaway", "delivery"],
    deliveryFee: 20,
    deliveryTimeMin: 30,
    takeawayPrepMin: 12,
    rating: 4.6,
    reviewCount: 1,
    hygieneRating: 4.5,
    distanceKm: 0.6,
    address: "Near University Main Gate, Guru Nanak Chowk",
    landmark: "University Main Gate",
    collegeArea: "vit",
    mapCoords: "18.4636,73.8682",
    contactPhone: "+919811239021",
    ownerId: "owner-02",
    ownerName: "Harpreet Singh",
    description: "Thick Dal Makhani simmered slow, butter rotis and weekend chicken specials with separate veg and non-veg counters.",
    coverImage: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=480&q=65",
    facilities: ["Separate Veg/Non-Veg", "AC Hall", "RO Water", "WiFi", "Parcel Counter"],
    dietTags: ["dairy", "gluten", "egg"],
    fssaiNumber: "11524998000245",
    fssaiStatus: "owner-provided",
    fssaiCheckedAt: null,
    kitchenPhotos: [],
    timings: {
      open: "08:00",
      close: "23:00",
      breakfast: { start: "08:00", end: "10:30" },
      lunch: { start: "12:15", end: "15:30" },
      snacks: { start: "17:00", end: "19:00" },
      dinner: { start: "19:30", end: "23:00" },
      weeklyHoliday: "Sunday",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "queue",
      minutes: 12,
      queueCount: 6,
      avgMinPerPerson: 2,
      updatedAt: _nowTimeMinus(6)
    },
    attendanceCutoff: { breakfast: "22:00", lunch: "11:00", snacks: "15:30", dinner: "18:00" },
    pauseRules: { allowed: true, deadlineHoursBefore: 6, benefit: "credit", note: "₹60 meal credit per skipped day." },
    pricing: { perPlate: 95, breakfast: 50, lunch: 95, dinner: 110, weekly: 950, monthly: 3600 },
    offers: [{ code: "PUNJAB50", desc: "₹50 off monthly plan" }],
    profileVisits: 389,
    mealPhotos: {
      breakfast: null,
      lunch: { url: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=480&q=65", date: _todayISO(), time: "12:30" },
      snacks: null,
      dinner: null
    },
    menuLastUpdated: _nowTimeMinus(18),
    menu: {
      breakfast: [
        { id: "m2-b1", name: "Aloo Paratha", desc: "2 stuffed parathas + curd", price: 50, veg: true, available: true, servingWeight: 2, unit: "pcs", gramsPerPiece: 93.4, indbCode: "ASC098", qtyPrepared: 120, qtyRemaining: 40, extraHelping: "paid", extraSabjiNote: "₹20/extra paratha", allergens: ["gluten", "dairy"], jain: false }
      ],
      lunch: [
        { id: "m2-l1", name: "Dal Makhani", desc: "Slow cooked black lentils", price: 50, veg: true, available: true, servingWeight: 200, unit: "ml", mlDensity: 1.05, indbCode: "OSR139", qtyPrepared: 12000, qtyRemaining: 4800, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "1 refill free", allergens: ["dairy"], jain: false },
        { id: "m2-l2", name: "Chicken Curry", desc: "Home-style spiced gravy", price: 110, veg: false, available: true, servingWeight: 220, unit: "g", indbCode: "ASC240", qtyPrepared: 11000, qtyRemaining: 3300, extraHelping: "paid", extraSabjiFree: false, extraSabjiNote: "₹25 extra gravy", allergens: [], jain: false },
        { id: "m2-l3", name: "Jeera Rice", desc: "Fragrant basmati rice", price: 40, veg: true, available: true, servingWeight: 200, unit: "g", indbCode: "BFP134", qtyPrepared: 14000, qtyRemaining: 5000, extraHelping: "unavailable", extraSabjiFree: false, extraSabjiNote: "", allergens: [], jain: true }
      ],
      snacks: [
        { id: "m2-s1", name: "Egg Bhurji Roll", desc: "2 eggs in soft wrap", price: 55, veg: false, available: true, servingWeight: 1, unit: "pcs", qtyPrepared: 60, qtyRemaining: 28, allergens: ["egg", "gluten"], jain: false }
      ],
      dinner: [
        { id: "m2-d1", name: "Butter Chicken Combo", desc: "3 rotis + rice + curry", price: 110, veg: false, available: true, servingWeight: 250, unit: "g", qtyPrepared: 12500, qtyRemaining: 9500, allergens: ["dairy", "gluten"], jain: false }
      ]
    },
    yesterdayMenu: { breakfast: [], lunch: [], snacks: [], dinner: [] },
    reviews: [
      { id: "rev-03", studentId: "student-03", studentName: "Rohan S.", date: _yesterdayISO(), taste: 5, quantity: 5, hygiene: 4.5, service: 4.5, value: 4.5, rating: 4.7, comment: "Huge portions and great Dal Makhani!", ownerReply: "Sat Sri Akal Rohan!" }
    ]
  },
  {
    id: "mess-03",
    isDemo: true,
    name: "Shree Krishna South Indian",
    tagline: "Idli, crispy dosa & unlimited sambar",
    category: "veg",
    serviceModes: ["dine-in", "takeaway"],
    deliveryFee: 0,
    deliveryTimeMin: 0,
    takeawayPrepMin: 8,
    rating: 4.7,
    reviewCount: 1,
    hygieneRating: 4.8,
    distanceKm: 0.4,
    address: "Behind College Library, Model Colony",
    landmark: "College Library",
    collegeArea: "mit",
    mapCoords: "18.5180,73.8150",
    contactPhone: "+919444155209",
    ownerId: "owner-03",
    ownerName: "K. Subramanian",
    description: "Light, affordable South Indian meals with fresh chutneys, unlimited sambar & rasam.",
    coverImage: "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?auto=format&fit=crop&w=480&q=65",
    facilities: ["Pure Veg", "Unlimited Sambar", "Filter Coffee", "Clean Seating"],
    dietTags: ["jain"],
    fssaiNumber: "11524998000367",
    fssaiStatus: "verified",
    fssaiCheckedAt: _yesterdayISO(),
    kitchenPhotos: [],
    timings: {
      open: "07:00",
      close: "22:00",
      breakfast: { start: "07:00", end: "10:30" },
      lunch: { start: "12:00", end: "15:00" },
      snacks: { start: "16:00", end: "18:30" },
      dinner: { start: "19:00", end: "22:00" },
      weeklyHoliday: "Monday",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "quick",
      minutes: 0,
      queueCount: 0,
      avgMinPerPerson: 1,
      updatedAt: _nowTimeMinus(4)
    },
    attendanceCutoff: { breakfast: "20:30", lunch: "10:30", snacks: "14:30", dinner: "17:30" },
    pauseRules: { allowed: true, deadlineHoursBefore: 3, benefit: "extra-days", note: "Pause any day before cutoff." },
    pricing: { perPlate: 65, breakfast: 35, lunch: 65, dinner: 65, weekly: 700, monthly: 2900 },
    offers: [{ code: "SAVER150", desc: "₹150 off monthly plan" }],
    profileVisits: 290,
    mealPhotos: {
      breakfast: { url: "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?auto=format&fit=crop&w=480&q=65", date: _todayISO(), time: "07:45" },
      lunch: null,
      snacks: null,
      dinner: null
    },
    menuLastUpdated: _nowTimeMinus(40),
    menu: {
      breakfast: [
        { id: "m3-b1", name: "Idli & Medu Vada", desc: "2 idlis, 1 vada, sambar", price: 40, veg: true, available: true, servingWeight: 3, unit: "pcs", qtyPrepared: 240, qtyRemaining: 60, allergens: [], jain: true }
      ],
      lunch: [
        { id: "m3-l1", name: "South Indian Full Meal", desc: "Rice, sambar, rasam, poriyal, curd", price: 65, veg: true, available: true, servingWeight: 350, unit: "g", indbCode: null, qtyPrepared: 21000, qtyRemaining: 9800, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "Unlimited sambar & poriyal", allergens: ["dairy"], jain: true },
        { id: "m3-l2", name: "Sambar Refill Bowl", desc: "Hot drumstick sambar", price: 0, veg: true, available: true, servingWeight: 180, unit: "ml", mlDensity: 1.03, indbCode: "ASC167", qtyPrepared: 18000, qtyRemaining: 7200, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "Always free", allergens: [], jain: true }
      ],
      snacks: [
        { id: "m3-s1", name: "Onion Uttapam", desc: "Thick crispy pancake", price: 45, veg: true, available: true, servingWeight: 1, unit: "pcs", gramsPerPiece: 139.5, indbCode: "ASC148", qtyPrepared: 70, qtyRemaining: 35, extraHelping: "unavailable", allergens: [], jain: false }
      ],
      dinner: [
        { id: "m3-d1", name: "Curd Rice Bowl", desc: "Tempered with curry leaves", price: 50, veg: true, available: true, servingWeight: 250, unit: "g", indbCode: "ASC126", qtyPrepared: 12500, qtyRemaining: 10000, extraHelping: "unavailable", allergens: ["dairy"], jain: true }
      ]
    },
    yesterdayMenu: { breakfast: [], lunch: [], snacks: [], dinner: [] },
    reviews: [
      { id: "rev-04", studentId: "student-04", studentName: "Karthik R.", date: _yesterdayISO(), taste: 5, quantity: 5, hygiene: 5, service: 4.5, value: 5, rating: 4.9, comment: "Best ₹2900 monthly mess near campus.", ownerReply: "" }
    ]
  },
  {
    id: "mess-04",
    isDemo: true,
    name: "Spice Route Biryani House",
    tagline: "Hyderabadi dum biryani & spicy gravies",
    category: "non-veg",
    serviceModes: ["takeaway", "delivery"],
    deliveryFee: 25,
    deliveryTimeMin: 35,
    takeawayPrepMin: 15,
    rating: 4.5,
    reviewCount: 1,
    hygieneRating: 4.4,
    distanceKm: 1.2,
    address: "Sports Complex Road, Lakeview Plaza",
    landmark: "Sports Complex",
    collegeArea: "coep",
    mapCoords: "18.5320,73.8490",
    contactPhone: "+919700188234",
    ownerId: "owner-04",
    ownerName: "Azhar Baig",
    description: "Slow-cooked Hyderabadi biryani, egg curry and parathas with late evening service.",
    coverImage: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=480&q=65",
    facilities: ["AC Dining", "Late Evening Service", "Parcel Box", "RO Water"],
    dietTags: ["egg", "dairy", "gluten"],
    fssaiNumber: "11524998000489",
    fssaiStatus: "owner-provided",
    fssaiCheckedAt: null,
    kitchenPhotos: [],
    timings: {
      open: "08:30",
      close: "23:30",
      breakfast: { start: "08:30", end: "11:00" },
      lunch: { start: "12:30", end: "16:00" },
      snacks: { start: "17:00", end: "19:30" },
      dinner: { start: "19:30", end: "23:30" },
      weeklyHoliday: "None",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "quick",
      minutes: 20,
      queueCount: 10,
      avgMinPerPerson: 2,
      updatedAt: _nowTimeMinus(10)
    },
    attendanceCutoff: { breakfast: "22:00", lunch: "11:00", snacks: "16:00", dinner: "18:30" },
    pauseRules: { allowed: false, deadlineHoursBefore: 12, benefit: "credit", note: "Weekly passes pause not available." },
    pricing: { perPlate: 110, breakfast: 45, lunch: 110, dinner: 120, weekly: 1100, monthly: 4100 },
    offers: [{ code: "BIRYANI15", desc: "Free raita on Friday biryani" }],
    profileVisits: 510,
    mealPhotos: { breakfast: null, lunch: null, snacks: null, dinner: null },
    menuLastUpdated: _nowTimeMinus(50),
    menu: {
      breakfast: [
        { id: "m4-b1", name: "Cheese Omelette Toast", desc: "2 eggs + 2 toast slices", price: 45, veg: false, available: true, servingWeight: 2, unit: "pcs", qtyPrepared: 80, qtyRemaining: 30, allergens: ["egg", "dairy", "gluten"], jain: false }
      ],
      lunch: [
        { id: "m4-l1", name: "Chicken Dum Biryani", desc: "Long grain rice + salan + raita", price: 110, veg: false, available: true, servingWeight: 380, unit: "g", qtyPrepared: 22800, qtyRemaining: 6840, allergens: ["dairy"], jain: false }
      ],
      snacks: [
        { id: "m4-s1", name: "Chicken 65 Plate", desc: "Crispy spiced bites", price: 80, veg: false, available: true, servingWeight: 180, unit: "g", qtyPrepared: 7200, qtyRemaining: 4500, allergens: ["egg"], jain: false }
      ],
      dinner: [
        { id: "m4-d1", name: "Egg Curry & Rice", desc: "2 eggs + ghee rice", price: 90, veg: false, available: true, servingWeight: 320, unit: "g", qtyPrepared: 16000, qtyRemaining: 12800, allergens: ["egg"], jain: false }
      ]
    },
    yesterdayMenu: { breakfast: [], lunch: [], snacks: [], dinner: [] },
    reviews: [
      { id: "rev-05", studentId: "student-05", studentName: "Faizan A.", date: _yesterdayISO(), taste: 5, quantity: 4.5, hygiene: 4.5, service: 4, value: 4.5, rating: 4.5, comment: "Amazing biryani aroma and tender chicken.", ownerReply: "" }
    ]
  },
  {
    id: "mess-05",
    isDemo: true,
    name: "Sai Krupa Maharashtrian Mess",
    tagline: "Hot jowar bhakri, pithla, thecha & budget thalis",
    category: "both",
    serviceModes: ["dine-in", "takeaway", "delivery"],
    deliveryFee: 10,
    deliveryTimeMin: 20,
    takeawayPrepMin: 8,
    rating: 4.4,
    reviewCount: 1,
    hygieneRating: 4.6,
    distanceKm: 0.2,
    address: "Opposite Boys Hostel Gate #3, Shivajinagar",
    landmark: "Boys Hostel Gate 3",
    collegeArea: "coep",
    mapCoords: "18.5285,73.8572",
    contactPhone: "+919975412093",
    ownerId: "owner-05",
    ownerName: "Kamalabai Shinde",
    description: "Closest pocket-saver mess to the hostel. Authentic pithla-bhakri, solkadhi and weekend Kolhapuri rassa.",
    coverImage: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=480&q=65",
    facilities: ["2 Min from Hostel", "Fresh Bhakri", "RO Water", "Budget Rate"],
    dietTags: ["peanuts", "gluten", "egg"],
    fssaiNumber: "11524998000512",
    fssaiStatus: "owner-provided",
    fssaiCheckedAt: null,
    kitchenPhotos: [],
    timings: {
      open: "07:00",
      close: "22:30",
      breakfast: { start: "07:00", end: "10:00" },
      lunch: { start: "12:00", end: "15:00" },
      snacks: { start: "16:30", end: "18:30" },
      dinner: { start: "19:00", end: "22:30" },
      weeklyHoliday: "None",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "quick",
      minutes: 5,
      queueCount: 3,
      avgMinPerPerson: 1.5,
      updatedAt: _nowTimeMinus(3)
    },
    attendanceCutoff: { breakfast: "20:00", lunch: "10:00", snacks: "15:00", dinner: "17:00" },
    pauseRules: { allowed: true, deadlineHoursBefore: 4, benefit: "extra-days", note: "Pause up to 5 days/month." },
    pricing: { perPlate: 60, breakfast: 30, lunch: 60, dinner: 70, weekly: 650, monthly: 2750 },
    offers: [{ code: "HOSTEL3", desc: "₹250 off for 3 roommates" }],
    profileVisits: 470,
    mealPhotos: { breakfast: null, lunch: null, snacks: null, dinner: null },
    menuLastUpdated: _nowTimeMinus(14),
    menu: {
      breakfast: [
        { id: "m5-b1", name: "Kanda Poha", desc: "With roasted peanuts & chai", price: 30, veg: true, available: true, servingWeight: 180, unit: "g", indbCode: "BFP044", qtyPrepared: 9000, qtyRemaining: 1800, extraHelping: "unavailable", allergens: ["peanuts"], jain: false }
      ],
      lunch: [
        { id: "m5-l1", name: "Pithla & Jowar Bhakri", desc: "2 hot bhakris + pithla + thecha", price: 60, veg: true, available: true, servingWeight: 2, unit: "pcs", indbCode: null, qtyPrepared: 200, qtyRemaining: 64, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "1 extra pithla bowl free", allergens: ["peanuts"], jain: false },
        { id: "m5-l2", name: "Solkadhi Glass", desc: "Cooling kokum-coconut drink", price: 15, veg: true, available: true, servingWeight: 200, unit: "ml", mlDensity: 1.0, indbCode: null, qtyPrepared: 8000, qtyRemaining: 3000, extraHelping: "unavailable", extraSabjiFree: false, extraSabjiNote: "", allergens: [], jain: true }
      ],
      snacks: [
        { id: "m5-s1", name: "Vada Pav (2 pcs)", desc: "With garlic chutney", price: 30, veg: true, available: true, servingWeight: 2, unit: "pcs", qtyPrepared: 120, qtyRemaining: 50, allergens: ["gluten", "peanuts"], jain: false }
      ],
      dinner: [
        { id: "m5-d1", name: "Shev Bhaji Thali", desc: "3 chapatis + gravy + rice", price: 60, veg: true, available: true, servingWeight: 3, unit: "pcs", qtyPrepared: 180, qtyRemaining: 140, allergens: ["gluten"], jain: false }
      ]
    },
    yesterdayMenu: { breakfast: [], lunch: [], snacks: [], dinner: [] },
    reviews: [
      { id: "rev-06", studentId: "student-06", studentName: "Pranav P.", date: _yesterdayISO(), taste: 4.5, quantity: 5, hygiene: 4.5, service: 4.5, value: 5, rating: 4.7, comment: "Cheapest and closest to hostel. Hot bhakri every day.", ownerReply: "" }
    ]
  },
  {
    id: "mess-06",
    isDemo: true,
    name: "Green Leaf Fitness Mess",
    tagline: "High-protein bowls, low oil & fresh salads",
    category: "veg",
    serviceModes: ["dine-in", "delivery"],
    deliveryFee: 20,
    deliveryTimeMin: 30,
    takeawayPrepMin: 0,
    rating: 4.9,
    reviewCount: 1,
    hygieneRating: 5.0,
    distanceKm: 0.9,
    address: "Above Gymkhana Fitness, Gymkhana Avenue",
    landmark: "Gymkhana Avenue",
    collegeArea: "mit",
    mapCoords: "18.5162,73.8330",
    contactPhone: "+919321477610",
    ownerId: "owner-06",
    ownerName: "Ananya Sen",
    description: "Designed for gym-goers and students who prefer low-oil, high-protein vegetarian meals with clear serving weights.",
    coverImage: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=480&q=65",
    facilities: ["Open Kitchen", "Low Oil", "High Protein", "AC Seating", "Allergen Labels"],
    dietTags: ["jain", "soy", "dairy", "tree-nuts"],
    fssaiNumber: "11524998000634",
    fssaiStatus: "verified",
    fssaiCheckedAt: _todayISO(),
    kitchenPhotos: [
      { url: "https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=480&q=60", date: _todayISO(), note: "Morning stainless steel counter inspection" }
    ],
    timings: {
      open: "06:30",
      close: "21:30",
      breakfast: { start: "06:30", end: "10:00" },
      lunch: { start: "12:00", end: "15:00" },
      snacks: { start: "16:30", end: "18:30" },
      dinner: { start: "19:00", end: "21:30" },
      weeklyHoliday: "None",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "quick",
      minutes: 10,
      queueCount: 4,
      avgMinPerPerson: 2.5,
      updatedAt: _nowTimeMinus(12)
    },
    attendanceCutoff: { breakfast: "20:00", lunch: "10:00", snacks: "15:00", dinner: "17:00" },
    pauseRules: { allowed: true, deadlineHoursBefore: 8, benefit: "credit", note: "Full meal credit if paused 8 hrs early." },
    pricing: { perPlate: 120, breakfast: 55, lunch: 120, dinner: 130, weekly: 1200, monthly: 4400 },
    offers: [{ code: "FIT2026", desc: "Free salad bowl on monthly plan" }],
    profileVisits: 230,
    mealPhotos: { breakfast: null, lunch: null, snacks: null, dinner: null },
    menuLastUpdated: _nowTimeMinus(20),
    menu: {
      breakfast: [
        { id: "m6-b1", name: "Sprouts & Paneer Salad", desc: "Moong sprouts + 60g paneer", price: 55, veg: true, available: true, servingWeight: 220, unit: "g", qtyPrepared: 8800, qtyRemaining: 4400, allergens: ["dairy", "tree-nuts"], jain: true }
      ],
      lunch: [
        { id: "m6-l1", name: "Protein Paneer & Soya Bowl", desc: "Paneer, soya, brown rice & dal", price: 120, veg: true, available: true, servingWeight: 380, unit: "g", qtyPrepared: 15200, qtyRemaining: 7600, allergens: ["dairy", "soy"], jain: true }
      ],
      snacks: [
        { id: "m6-s1", name: "Roasted Makhana", desc: "Olive oil & light salt", price: 40, veg: true, available: true, servingWeight: 60, unit: "g", qtyPrepared: 3000, qtyRemaining: 1800, allergens: [], jain: true }
      ],
      dinner: [
        { id: "m6-d1", name: "Quinoa Khichdi", desc: "With veggies & curd", price: 120, veg: true, available: true, servingWeight: 300, unit: "g", indbCode: "OSR107", qtyPrepared: 12000, qtyRemaining: 10500, extraHelping: "unavailable", allergens: ["dairy"], jain: true }
      ]
    },
    yesterdayMenu: { breakfast: [], lunch: [], snacks: [], dinner: [] },
    reviews: [
      { id: "rev-07", studentId: "student-07", studentName: "Tanmay B.", date: _yesterdayISO(), taste: 4.8, quantity: 4.8, hygiene: 5, service: 5, value: 4.8, rating: 4.9, comment: "Spotless kitchen and great protein servings.", ownerReply: "" }
    ]
  },
  {
    id: "mess-07",
    isDemo: true,
    name: "Maharaja Rajasthani Dining",
    tagline: "Dal baati churma & unlimited ghee thalis",
    category: "veg",
    serviceModes: ["dine-in", "takeaway"],
    deliveryFee: 0,
    deliveryTimeMin: 0,
    takeawayPrepMin: 12,
    rating: 4.6,
    reviewCount: 1,
    hygieneRating: 4.7,
    distanceKm: 1.5,
    address: "Station Road, Near Polytechnic Gate",
    landmark: "Polytechnic Gate",
    collegeArea: "vit",
    mapCoords: "18.4690,73.8720",
    contactPhone: "+919414022918",
    ownerId: "owner-07",
    ownerName: "Bhairon Singh",
    description: "Warm Rajasthani hospitality with unlimited ghee phulkas, panchmel dal and gatte ki sabzi.",
    coverImage: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=480&q=65",
    facilities: ["Unlimited Thali", "Pure Veg", "AC Hall", "Sweet Included"],
    dietTags: ["jain", "dairy", "gluten", "tree-nuts"],
    fssaiNumber: "11524998000756",
    fssaiStatus: "owner-provided",
    fssaiCheckedAt: null,
    kitchenPhotos: [],
    timings: {
      open: "08:00",
      close: "22:30",
      breakfast: { start: "08:00", end: "10:30" },
      lunch: { start: "12:00", end: "15:30" },
      snacks: { start: "16:30", end: "18:30" },
      dinner: { start: "19:30", end: "22:30" },
      weeklyHoliday: "Tuesday",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "quick",
      minutes: 10,
      queueCount: 5,
      avgMinPerPerson: 2,
      updatedAt: _nowTimeMinus(45) // Older than 30 min -> will auto-hide!
    },
    attendanceCutoff: { breakfast: "21:00", lunch: "10:30", snacks: "15:00", dinner: "17:30" },
    pauseRules: { allowed: true, deadlineHoursBefore: 4, benefit: "extra-days", note: "Extra days valid next month." },
    pricing: { perPlate: 85, breakfast: 45, lunch: 85, dinner: 90, weekly: 880, monthly: 3400 },
    offers: [{ code: "ROYAL10", desc: "10th thali free on card" }],
    profileVisits: 195,
    mealPhotos: { breakfast: null, lunch: null, snacks: null, dinner: null },
    menuLastUpdated: _nowTimeMinus(60),
    menu: {
      breakfast: [
        { id: "m7-b1", name: "Pyaz Kachori", desc: "With tamarind chutney", price: 40, veg: true, available: true, servingWeight: 2, unit: "pcs", gramsPerPiece: 100.7, indbCode: "ASC365", qtyPrepared: 90, qtyRemaining: 30, extraHelping: "unavailable", allergens: ["gluten"], jain: false }
      ],
      lunch: [
        { id: "m7-l1", name: "Dal Baati Churma", desc: "4 baatis, dal & sweet churma", price: 85, veg: true, available: true, servingWeight: 4, unit: "pcs", indbCode: null, qtyPrepared: 160, qtyRemaining: 52, extraHelping: "free", extraSabjiFree: true, extraSabjiNote: "Unlimited dal & gatte", allergens: ["gluten", "dairy", "tree-nuts"], jain: true }
      ],
      snacks: [
        { id: "m7-s1", name: "Mirchi Vada", desc: "Mild green chili fritter", price: 35, veg: true, available: true, servingWeight: 2, unit: "pcs", qtyPrepared: 80, qtyRemaining: 40, allergens: ["gluten"], jain: false }
      ],
      dinner: [
        { id: "m7-d1", name: "Bajra Khichdi & Kadhi", desc: "With desi ghee", price: 90, veg: true, available: true, servingWeight: 300, unit: "g", qtyPrepared: 12000, qtyRemaining: 9600, allergens: ["dairy"], jain: true }
      ]
    },
    yesterdayMenu: { breakfast: [], lunch: [], snacks: [], dinner: [] },
    reviews: [
      { id: "rev-08", studentId: "student-08", studentName: "Mohit A.", date: _yesterdayISO(), taste: 5, quantity: 5, hygiene: 4.5, service: 5, value: 4.5, rating: 4.8, comment: "Real desi ghee taste!", ownerReply: "" }
    ]
  },
  {
    id: "mess-08",
    isDemo: true,
    name: "Campus Night Owl Canteen",
    tagline: "Inside campus, open till 2 AM for exam nights",
    category: "both",
    serviceModes: ["dine-in", "takeaway", "delivery"],
    deliveryFee: 0,
    deliveryTimeMin: 15,
    takeawayPrepMin: 6,
    rating: 4.3,
    reviewCount: 1,
    hygieneRating: 4.2,
    distanceKm: 0.1,
    address: "Ground Floor, Student Activity Center, Main Campus",
    landmark: "Inside Campus (SAC)",
    collegeArea: "iiit",
    mapCoords: "18.5290,73.8555",
    contactPhone: "+919890133490",
    ownerId: "owner-08",
    ownerName: "Devendra Verma",
    description: "Zero walking distance inside campus! Quick meals, eggs, coffee and late-night snacks during exams.",
    coverImage: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=480&q=65",
    facilities: ["Inside Campus", "Open Till 2 AM", "Phone Charging", "Quick Counter"],
    dietTags: ["egg", "dairy", "gluten", "soy"],
    fssaiNumber: "11524998000878",
    fssaiStatus: "owner-provided",
    fssaiCheckedAt: null,
    kitchenPhotos: [],
    timings: {
      open: "07:00",
      close: "23:59",
      breakfast: { start: "07:00", end: "11:00" },
      lunch: { start: "12:00", end: "16:00" },
      snacks: { start: "16:30", end: "20:00" },
      dinner: { start: "19:30", end: "23:59" },
      weeklyHoliday: "None",
      tempClosed: false,
      tempCloseReason: ""
    },
    waiting: {
      mode: "quick",
      minutes: 5,
      queueCount: 2,
      avgMinPerPerson: 1.5,
      updatedAt: _nowTimeMinus(5)
    },
    attendanceCutoff: { breakfast: "22:00", lunch: "11:00", snacks: "15:30", dinner: "18:30" },
    pauseRules: { allowed: true, deadlineHoursBefore: 2, benefit: "credit", note: "Flexible for exam weeks." },
    pricing: { perPlate: 65, breakfast: 30, lunch: 65, dinner: 70, weekly: 680, monthly: 2850 },
    offers: [{ code: "EXAM50", desc: "Maggi + Coffee ₹50 after 11 PM" }],
    profileVisits: 620,
    mealPhotos: { breakfast: null, lunch: null, snacks: null, dinner: null },
    menuLastUpdated: _nowTimeMinus(10),
    menu: {
      breakfast: [
        { id: "m8-b1", name: "Egg Bhurji Pav", desc: "2 eggs + 2 pav", price: 40, veg: false, available: true, servingWeight: 2, unit: "pcs", qtyPrepared: 100, qtyRemaining: 44, allergens: ["egg", "gluten"], jain: false }
      ],
      lunch: [
        { id: "m8-l1", name: "Campus Veg Thali", desc: "4 rotis, sabzi, dal, rice", price: 65, veg: true, available: true, servingWeight: 320, unit: "g", indbCode: null, qtyPrepared: 19200, qtyRemaining: 8000, extraHelping: "paid", extraSabjiFree: false, extraSabjiNote: "₹15 extra sabzi", allergens: ["gluten"], jain: false }
      ],
      snacks: [
        { id: "m8-s1", name: "Veg Masala Maggi", desc: "Hot bowl with veggies", price: 35, veg: true, available: true, servingWeight: 200, unit: "g", qtyPrepared: 10000, qtyRemaining: 5200, allergens: ["gluten", "soy"], jain: false }
      ],
      dinner: [
        { id: "m8-d1", name: "Egg Fried Rice", desc: "Wok tossed with soy sauce", price: 70, veg: false, available: true, servingWeight: 280, unit: "g", qtyPrepared: 11200, qtyRemaining: 8400, allergens: ["egg", "soy"], jain: false }
      ]
    },
    yesterdayMenu: { breakfast: [], lunch: [], snacks: [], dinner: [] },
    reviews: [
      { id: "rev-09", studentId: "student-09", studentName: "Devansh R.", date: _yesterdayISO(), taste: 4, quantity: 4.5, hygiene: 4, service: 5, value: 5, rating: 4.5, comment: "Lifesaver during exam nights!", ownerReply: "" }
    ]
  }
];

const INITIAL_NGOS = [
  {
    id: "ngo-01",
    isDemo: true,
    orgName: "Seva Food Bank Pune",
    regNumber: "MH/PUN/2021/NGO-0412",
    contactPerson: "Meera Kulkarni",
    phone: "+919822100412",
    email: "seva.foodbank@demo.org",
    address: "Deccan Gymkhana, Pune 411004",
    serviceArea: "Shivajinagar, Deccan, Kothrud",
    status: "approved" // "pending" | "approved" | "rejected"
  },
  {
    id: "ngo-02",
    isDemo: true,
    orgName: "Asha Roti Foundation",
    regNumber: "MH/PUN/2022/NGO-0891",
    contactPerson: "Rakesh Patil",
    phone: "+919822200891",
    email: "asha.roti@demo.org",
    address: "Bibwewadi Main Road, Pune 411037",
    serviceArea: "Bibwewadi, Katraj, Swargate",
    status: "approved"
  },
  {
    id: "ngo-03",
    isDemo: true,
    orgName: "Vidya Care Youth Trust",
    regNumber: "MH/PUN/2024/NGO-1204",
    contactPerson: "Neha Deshpande",
    phone: "+919822301204",
    email: "vidyacare@demo.org",
    address: "Hinjawadi Phase 1, Pune 411057",
    serviceArea: "Hinjawadi, Wakad, Baner",
    status: "pending"
  }
];

const INITIAL_SURPLUS = [
  {
    id: "sur-01",
    isDemo: true,
    messId: "mess-01",
    messName: "Annapurna Pure Veg Mess",
    foodItems: "Steamed Rice, Gujarati Dal & Chapatis",
    quantity: 12,
    unit: "kg",
    servingsEstimate: 35,
    vegType: "veg",
    cookedAt: _hhmmNowMinus(60),
    safeTillISO: _nowTimePlus(180),
    pickupAddress: "Shanti Nagar Lane 2, College Back Gate",
    photo: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=400&q=60",
    safetyConfirmed: true,
    status: "available", // "available" | "claimed" | "collected" | "expired"
    claimedByNgoId: null,
    claimedByNgoName: null,
    pickupConditionNote: "",
    createdAt: _nowTimeMinus(30)
  },
  {
    id: "sur-02",
    isDemo: true,
    messId: "mess-02",
    messName: "Royal Feast Punjabi Rasoi",
    foodItems: "Jeera Rice & Dal Makhani (untouched vessel)",
    quantity: 9,
    unit: "kg",
    servingsEstimate: 28,
    vegType: "veg",
    cookedAt: _hhmmNowMinus(90),
    safeTillISO: _nowTimeMinus(240),
    pickupAddress: "Guru Nanak Chowk, University Gate",
    photo: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=400&q=60",
    safetyConfirmed: true,
    status: "collected",
    claimedByNgoId: "ngo-01",
    claimedByNgoName: "Seva Food Bank Pune",
    pickupConditionNote: "Hot, covered, fresh smell — distributed to 28 people.",
    createdAt: _nowTimeMinus(360)
  },
  {
    id: "sur-03",
    isDemo: true,
    messId: "mess-05",
    messName: "Sai Krupa Maharashtrian Mess",
    foodItems: "Pithla & Jowar Bhakri",
    quantity: 6,
    unit: "kg",
    servingsEstimate: 20,
    vegType: "veg",
    cookedAt: _hhmmNowMinus(120),
    safeTillISO: _nowTimeMinus(60),
    pickupAddress: "Opposite Boys Hostel Gate #3",
    photo: "",
    safetyConfirmed: true,
    status: "collected",
    claimedByNgoId: "ngo-02",
    claimedByNgoName: "Asha Roti Foundation",
    pickupConditionNote: "Packed cleanly in steel dabbas.",
    createdAt: _nowTimeMinus(400)
  }
];

const INITIAL_BOOKINGS = [
  {
    id: "BK-1001",
    passCode: "MF-4821",
    messId: "mess-01",
    messName: "Annapurna Pure Veg Mess",
    studentId: "student-01",
    studentName: "Aditya Deshmukh",
    studentPhone: "+919822014589",
    planType: "Monthly Plan",
    mealType: "lunch",
    orderMode: "dine-in",
    deliveryAddress: "",
    date: _todayISO(),
    amount: 70,
    status: "completed", // "confirmed" | "completed" | "cancelled"
    qrUsed: true,
    createdAt: _nowTimeMinus(240)
  },
  {
    id: "BK-1002",
    passCode: "MF-7392",
    messId: "mess-01",
    messName: "Annapurna Pure Veg Mess",
    studentId: "student-01",
    studentName: "Aditya Deshmukh",
    studentPhone: "+919822014589",
    planType: "Single Meal",
    mealType: "dinner",
    orderMode: "takeaway",
    deliveryAddress: "",
    date: _todayISO(),
    amount: 70,
    status: "confirmed",
    qrUsed: false,
    createdAt: _nowTimeMinus(30)
  },
  {
    id: "BK-1003",
    passCode: "MF-5519",
    messId: "mess-02",
    messName: "Royal Feast Punjabi Rasoi",
    studentId: "student-01",
    studentName: "Aditya Deshmukh",
    studentPhone: "+919822014589",
    planType: "Single Meal",
    mealType: "lunch",
    orderMode: "delivery",
    deliveryAddress: "Hostel Block B, Room 204",
    date: _todayISO(),
    amount: 115,
    status: "confirmed",
    qrUsed: false,
    createdAt: _nowTimeMinus(90)
  }
];

const INITIAL_ATTENDANCE = [
  { id: "att-1", messId: "mess-01", studentId: "student-01", studentName: "Aditya Deshmukh", date: _todayISO(), meal: "lunch", choice: "yes", updatedAt: _nowTimeMinus(180) },
  { id: "att-2", messId: "mess-01", studentId: "student-02", studentName: "Sneha Kulkarni", date: _todayISO(), meal: "lunch", choice: "yes", updatedAt: _nowTimeMinus(160) },
  { id: "att-3", messId: "mess-01", studentId: "student-03", studentName: "Rohan Sharma", date: _todayISO(), meal: "lunch", choice: "no", updatedAt: _nowTimeMinus(150) },
  { id: "att-4", messId: "mess-01", studentId: "student-04", studentName: "Karthik Raja", date: _todayISO(), meal: "dinner", choice: "yes", updatedAt: _nowTimeMinus(100) }
];

const INITIAL_WASTE_LOGS = [
  { id: "w-1", messId: "mess-01", date: _todayISO(), meal: "breakfast", cookedKg: 14, eatenKg: 12.2, donatedKg: 1.3, thrownKg: 0.5, topLeftoverDish: "Indori Poha" },
  { id: "w-2", messId: "mess-01", date: _yesterdayISO(), meal: "lunch", cookedKg: 42, eatenKg: 35, donatedKg: 5.5, thrownKg: 1.5, topLeftoverDish: "Steamed Rice" },
  { id: "w-3", messId: "mess-01", date: _yesterdayISO(), meal: "dinner", cookedKg: 36, eatenKg: 31, donatedKg: 4.0, thrownKg: 1.0, topLeftoverDish: "Aloo Gobi" },
  { id: "w-4", messId: "mess-02", date: _yesterdayISO(), meal: "lunch", cookedKg: 48, eatenKg: 37, donatedKg: 9.0, thrownKg: 2.0, topLeftoverDish: "Jeera Rice" }
];

const INITIAL_PAUSES = [
  { id: "p-1", messId: "mess-01", studentId: "student-01", studentName: "Aditya Deshmukh", fromDate: "2026-12-26", toDate: "2026-12-28", days: 3, benefit: "extra-days", status: "approved", createdAt: _nowTimeMinus(300) }
];

const INITIAL_POLLS = [
  {
    id: "poll-01",
    messId: "mess-01",
    title: "Next Sunday Special Lunch",
    options: [
      { id: "opt-1", label: "Chole Bhature & Lassi", votes: 14 },
      { id: "opt-2", label: "Paneer Biryani & Raita", votes: 19 },
      { id: "opt-3", label: "Pav Bhaji & Pulao", votes: 11 }
    ],
    voters: ["student-02", "student-03"],
    createdAt: _yesterdayISO()
  },
  {
    id: "poll-02",
    messId: "mess-02",
    title: "Friday Dinner Dish Vote",
    options: [
      { id: "opt-1", label: "Rajma Chawal", votes: 9 },
      { id: "opt-2", label: "Kadai Paneer & Naan", votes: 17 },
      { id: "opt-3", label: "Chicken Tikka Masala", votes: 21 }
    ],
    voters: [],
    createdAt: _yesterdayISO()
  }
];

const INITIAL_EXPENSES = [
  { id: "exp-1", date: _todayISO(), messName: "Annapurna Pure Veg Mess", meal: "lunch", amount: 70, note: "Special Thali" },
  { id: "exp-2", date: _yesterdayISO(), messName: "Sai Krupa Maharashtrian Mess", meal: "dinner", amount: 60, note: "Pithla Bhakri" },
  { id: "exp-3", date: _yesterdayISO(), messName: "Shree Krishna South Indian", meal: "breakfast", amount: 40, note: "Idli Vada" },
  { id: "exp-4", date: _yesterdayISO(), messName: "Royal Feast Punjabi Rasoi", meal: "lunch", amount: 95, note: "Dal Makhani Thali" }
];

const INITIAL_NOTIFICATIONS = [
  { id: "n-1", messId: "mess-01", title: "Menu updated: Annapurna Pure Veg Mess", body: "Today's lunch photo uploaded with Paneer Makhani & Dal.", time: _nowTimeMinus(25), read: false },
  { id: "n-2", messId: "mess-05", title: "Low wait time: Sai Krupa Mess", body: "Wait time updated to 5 min — good time to eat!", time: _nowTimeMinus(5), read: false }
];

// Demo accounts (NO passwords stored anywhere!)
const DEMO_USERS = {
  student: { id: "student-01", name: "Aditya Deshmukh", email: "aditya@demo.edu", phone: "+919822014589", college: "COEP Tech University", hostel: "Hostel Block B", role: "student", subscribedMessId: "mess-01" },
  owner: { id: "owner-01", name: "Ramchandra Joshi", email: "joshi@demo.mess", phone: "+919822014589", messId: "mess-01", role: "owner" },
  ngo: { id: "ngo-01", name: "Meera Kulkarni", orgName: "Seva Food Bank Pune", email: "seva.foodbank@demo.org", phone: "+919822100412", ngoId: "ngo-01", role: "ngo" },
  admin: { id: "admin-01", name: "NutriSpot Admin", email: "admin@nutrispot.demo", role: "admin" }
};
