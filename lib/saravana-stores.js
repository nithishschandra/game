(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SaravanaStores = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const BUILDING_ID = 'dept_bldg';

  const FLOOR_NAMES = {
    0: 'Ground Floor — Main Showroom',
    1: '1F — Silk Sarees & Jewellery',
    2: '2F — Fashion & Apparel',
    3: '3F — Home & Lifestyle',
    4: 'Rooftop — Restaurant & Skyline Lounge'
  };

  const DEPARTMENTS = {
    gf_sarees: {
      floor: 0,
      title: 'Ground Floor • Main Textile & Saree Showroom',
      subtitle: 'Everyday cottons, festive prints & handloom silks',
      items: [
        { id: 'gf_cotton_saree', name: 'Chettinad Cotton Saree', price: 1850, category: 'Textiles', icon: '🥻', desc: 'Breathable handwoven Chettinad checks with traditional temple border.' },
        { id: 'gf_sungudi_saree', name: 'Madurai Sungudi Saree', price: 2250, category: 'Textiles', icon: '🧶', desc: 'Tie-and-dye heritage cotton with rich contrast zari pallu.' },
        { id: 'gf_linen_veshti', name: 'Ramraj Zari Border Veshti', price: 950, category: 'Traditional', icon: '👔', desc: 'Crisp pure white cotton dhoti with woven golden Kasavu border.' }
      ]
    },
    gf_fabrics: {
      floor: 0,
      title: 'Ground Floor • Dress Materials & Fabric Shelves',
      subtitle: 'Unstitched suiting, shirting & salwar fabric rolls',
      items: [
        { id: 'gf_silk_cotton', name: 'Kanchi Silk-Cotton Unstitched Set', price: 2600, category: 'Fabrics', icon: '🧵', desc: '3-piece salwar material with embroidered organza dupatta.' },
        { id: 'gf_raymond_suit', name: 'Signature Tailored Suiting Cut (3m)', price: 3400, category: 'Fabrics', icon: '🪡', desc: 'Fine wool-blend suiting length ideal for formal occasions.' },
        { id: 'gf_handloom_shawl', name: 'Handloom Angavastram & Towel Set', price: 680, category: 'Textiles', icon: '🧣', desc: 'Soft combed cotton festive shawl with woven gold stripe.' }
      ]
    },
    f1_silk: {
      floor: 1,
      title: '1F • Kanchipuram Silk Saree Pavilion',
      subtitle: 'Authentic pure mulberry silk woven with silver-gold zari',
      items: [
        { id: 'f1_kanchi_classic', name: 'Pure Kanchipuram Korvai Silk Saree', price: 14500, category: 'Silk Sarees', icon: '🥻', desc: 'Silk-Mark certified Korvai weave with peacock & rudraksham motifs.' },
        { id: 'f1_soft_silk', name: 'Pastel Kanchi Soft Silk Saree', price: 9800, category: 'Silk Sarees', icon: '✨', desc: 'Featherlight drape in peacock teal with rose-gold zari border.' }
      ]
    },
    f1_bridal: {
      floor: 1,
      title: '1F • Wedding & Designer Saree Gallery',
      subtitle: 'Bridal muhurtham couture & intricate zardozi handwork',
      items: [
        { id: 'f1_muhurtham_red', name: 'Royal Muhurtham Bridal Kanchipuram', price: 24500, category: 'Wedding Sarees', icon: '👑', desc: 'Heirloom crimson bridal silk woven with dense 24k gold zari.' },
        { id: 'f1_designer_organza', name: 'Designer Sequin Georgette Saree', price: 7900, category: 'Designer Sarees', icon: '💃', desc: 'Contemporary reception drape with hand-beaded floral border.' }
      ]
    },
    f1_jewel: {
      floor: 1,
      title: '1F • Heritage Jewellery Glass Showcase',
      subtitle: 'Temple gold necklaces, Kemp chokers & bridal ornaments',
      items: [
        { id: 'f1_temple_haram', name: 'Lakshmi Temple Coin Haram Set', price: 18500, category: 'Jewellery', icon: '📿', desc: 'Traditional South Indian matte-gold Kemp stone necklace & jhumkas.' },
        { id: 'f1_bangle_set', name: '22k Gold-Plated Bridal Bangles (6pc)', price: 4200, category: 'Bridal Accessories', icon: '💍', desc: 'Carved floral kada bangles set with ruby & emerald cabochons.' }
      ]
    },
    f1_cosmetics: {
      floor: 1,
      title: '1F • Bridal Cosmetics & Fragrance Boutique',
      subtitle: 'Kajal, jasmine attar, matte lip tints & bridal hairpieces',
      items: [
        { id: 'f1_bridal_kit', name: 'Radiant Bridal Cosmetics Trousseau Box', price: 3200, category: 'Cosmetics', icon: '💄', desc: 'Complete matte lipstick, waterproof kohl, shimmer palette & compact.' },
        { id: 'f1_jasmine_attar', name: 'Madurai Malli Botanical Perfume (50ml)', price: 1150, category: 'Cosmetics', icon: '🌸', desc: 'Long-lasting fresh Tamil Nadu jasmine & sandalwood essence.' }
      ]
    },
    f2_men: {
      floor: 2,
      title: '2F • Men’s Fashion (Formal, Casual & Ethnic)',
      subtitle: 'Linen shirts, tailored blazers & festive kurtas',
      items: [
        { id: 'f2_kurta_set', name: 'Embroidered Silk Kurta & Pyjama Set', price: 3100, category: "Men's Ethnic", icon: '🧥', desc: 'Mandarin-collar festive kurta in royal indigo with subtle mirror trim.' },
        { id: 'f2_formal_blazer', name: 'Slim-Fit Navy Formal Blazer', price: 4800, category: "Men's Formal", icon: '👔', desc: 'Structured stretch-linen blazer tailored for office & evening events.' },
        { id: 'f2_casual_polo', name: 'Combed Cotton Casual Polo & Chinos', price: 1950, category: "Men's Casual", icon: '👕', desc: 'Breathable coastal-weather cotton ensemble.' }
      ]
    },
    f2_women: {
      floor: 2,
      title: '2F • Women’s Fashion & Ethnic Studio',
      subtitle: 'Anarkali suits, western kurtis & evening dresses',
      items: [
        { id: 'f2_anarkali', name: 'Festive Chanderi Anarkali Gown', price: 3600, category: "Women's Ethnic", icon: '👗', desc: 'Floor-length flared Anarkali with golden gota patti dupatta.' },
        { id: 'f2_office_kurti', name: 'Chikankari Cotton Kurti & Palazzo', price: 1750, category: "Women's Casual", icon: '👚', desc: 'Hand-embroidered ivory kurti paired with wide-leg palazzos.' }
      ]
    },
    f2_kids: {
      floor: 2,
      title: '2F • Kids’ Festive & Casual Corner',
      subtitle: 'Pattu Pavadai sets, boys sherwanis & playful wear',
      items: [
        { id: 'f2_pattu_pavadai', name: 'Traditional Kids Pattu Pavadai Set', price: 1650, category: "Children's Wear", icon: '🎀', desc: 'Bright silk-blend skirt & blouse with classic temple gold trim.' },
        { id: 'f2_kids_denim', name: 'Junior Graphic Tee & Jogger Set', price: 980, category: "Children's Casual", icon: '🧒', desc: 'Soft organic cotton activewear set for everyday play.' }
      ]
    },
    f2_foot: {
      floor: 2,
      title: '2F • Footwear, Handbags & Accessories',
      subtitle: 'Leather sandals, embroidered potlis & silk clutches',
      items: [
        { id: 'f2_silk_handbag', name: 'Kanchipuram Zari Tote Handbag', price: 2100, category: 'Handbags', icon: '👜', desc: 'Structured silk brocade handbag with brass clasp & shoulder strap.' },
        { id: 'f2_kolhapuri', name: 'Handcrafted Tan Leather Sandals', price: 1450, category: 'Footwear', icon: '👡', desc: 'Cushioned sole ethnic & casual leather sandals.' },
        { id: 'f2_chrono_watch', name: 'Rose-Gold Mesh Dress Watch', price: 2950, category: 'Accessories', icon: '⌚', desc: 'Scratch-resistant sapphire dial timepiece.' }
      ]
    },
    f3_kitchen: {
      floor: 3,
      title: '3F • Kitchen Appliances, Cookware & Utensils',
      subtitle: 'South Indian wet grinders, idli steamers & brass cookware',
      items: [
        { id: 'f3_wet_grinder', name: 'Tabletop Tilting Wet Grinder (2L)', price: 4600, category: 'Kitchen Appliances', icon: '🥣', desc: 'High-torque silent stone grinder built for crispy dosa & idli batter.' },
        { id: 'f3_brass_dabara', name: 'Heavy Brass Filter Kaapi & Idli Set', price: 1450, category: 'Cookware & Utensils', icon: '☕', desc: 'Authentic Kumbakonam brass coffee filter, davara-tumbler & 4-plate steamer.' }
      ]
    },
    f3_decor: {
      floor: 3,
      title: '3F • Home Decor & Designer Lighting',
      subtitle: 'Brass Kuthuvilakku lamps, Tanjore art & chandeliers',
      items: [
        { id: 'f3_vilakku_lamp', name: 'Carved Brass Peacock Kuthuvilakku', price: 2400, category: 'Home Decor', icon: '🪔', desc: 'Hand-cast traditional Tamil brass oil lamp with 5-wick floral top.' },
        { id: 'f3_crystal_lamp', name: 'Warm LED Brass Table Lamp', price: 1950, category: 'Lighting', icon: '💡', desc: 'Dimmable warm amber bedside & living room accent lamp.' }
      ]
    },
    f3_elec: {
      floor: 3,
      title: '3F • Electronics & Smart Living Showcase',
      subtitle: '4K QLED TVs, Dolby soundbars & air coolers',
      items: [
        { id: 'f3_smart_tv', name: '43" Ultra HD Smart LED TV', price: 24000, category: 'Electronics', icon: '📺', desc: 'HDR10+ vivid display with built-in streaming & Tamil voice remote.' },
        { id: 'f3_bluetooth_bar', name: '160W Dolby Soundbar & Sub', price: 6800, category: 'Electronics', icon: '🔊', desc: 'Rich cinema acoustics with wireless Bluetooth 5.3.' }
      ]
    },
    f3_furn: {
      floor: 3,
      title: '3F • Furniture & Handloom Bedding Gallery',
      subtitle: 'Chettinad teakwood seating & pure cotton bedsheets',
      items: [
        { id: 'f3_teak_chair', name: 'Athangudi Teak Accent Lounge Chair', price: 11500, category: 'Furniture', icon: '🛋️', desc: 'Seasoned Burma teak frame with woven cane & velvet cushion.' },
        { id: 'f3_bedding_set', name: 'Erode 400TC Cotton King Bedding Set', price: 2200, category: 'Bedding', icon: '🛏️', desc: 'Breathable floral block-print king bedsheet with 4 pillow covers.' }
      ]
    },
    f4_restaurant: {
      floor: 4,
      title: 'Rooftop • Saravana Terrace Tiffin & Dining',
      subtitle: 'Fresh South Indian meals served hot with Chennai skyline views',
      isRestaurant: true,
      items: [
        { id: 'f4_ghee_roast', name: 'Madurai Ghee Roast Dosa & Filter Kaapi', price: 280, category: 'Rooftop Dining', icon: '🍛', desc: 'Crisp golden ghee roast served with 3 chutneys, sambar & degree kaapi.' },
        { id: 'f4_biryani_meal', name: 'Dindigul Seeraga Samba Veg/Special Biryani', price: 360, category: 'Rooftop Dining', icon: '🍲', desc: 'Fragrant spiced biryani served with onion raita & warm brinjal gravy.' },
        { id: 'f4_jigarthanda', name: 'Chilled Madurai Special Jigarthanda', price: 160, category: 'Desserts & Drinks', icon: '🍨', desc: 'Creamy almond gum, nannari & reduced-milk basundi topped with ice cream.' }
      ]
    }
  };

  const PRODUCT_BY_ID = new Map();
  for (const [deptKey, dept] of Object.entries(DEPARTMENTS)) {
    for (const item of dept.items) {
      PRODUCT_BY_ID.set(item.id, { ...item, deptKey, floor: dept.floor, isRestaurant: Boolean(dept.isRestaurant) });
    }
  }

  function buildSaravanaInteriorLayout(b, baseLayout) {
    // 5 Accessible Levels (0..4): 0F Main Showroom, 1F Silk/Jewellery, 2F Fashion, 3F Home/Electronics, 4F Rooftop Restaurant
    const flH = baseLayout.floorHeight;
    const baseY = baseLayout.baseY;
    const minX = b.x + 12; // 652
    const maxX = b.x + b.w - 12; // 968
    const minY = b.y + 12; // 72
    const maxY = b.y + b.h - 12; // 258

    // Keep West (661) & East (959) staircases cleanly outside interior room partitions (x: 682..938)
    const aisleLeft = b.x + 42;  // 682
    const aisleRight = b.x + b.w - 42; // 938
    const midX = b.x + b.w * 0.5; // 810

    const rooms = [];
    const walls = [];
    const doors = [];
    const furnitureColliders = [];
    const stations = [];
    const signs = [];

    const addWall = (id, fl, x, y, w, h) => walls.push({ id, floor: fl, x, y, w, h });
    const addDoor = (id, fl, x, y, width, roomId, label, locked = false, requiredRole = 'none') =>
      doors.push({ id, floor: fl, x, y, width, roomId, label, locked, requiredRole });

    // Helper for billing counter collider + interactive station
    const addBilling = (fl, x, y, label) => {
      stations.push({
        id: `saravana_f${fl}_billing`,
        floor: fl,
        x,
        y: y + 15,
        dir: 'up',
        kind: 'activity',
        action: 'billing_counter',
        icon: '💳',
        label
      });
      furnitureColliders.push({ floor: fl, x: x - 18, y: y - 7, w: 36, h: 12, prop: 'billing' });
    };

    const addBrowseStation = (id, fl, x, y, deptKey, icon, label) => {
      stations.push({
        id,
        floor: fl,
        x,
        y: y + 16,
        dir: 'up',
        kind: 'activity',
        action: 'browse_dept',
        deptKey,
        icon,
        label
      });
      furnitureColliders.push({ floor: fl, x: x - 16, y: y - 6, w: 32, h: 12, prop: deptKey });
    };

    // ================= GROUND FLOOR (0) =================
    // North Back Rooms (y: 72..148) + Wide Grand Main Retail Atrium (y: 148..258)
    rooms.push(
      { id: 'dept_bldg_f0_lobby', floor: 0, name: 'Main Textile Showroom & Atrium', type: 'retail', bounds: { minX, maxX, minY: b.y + 92, maxY } },
      { id: 'dept_bldg_f0_left',  floor: 0, name: 'Saree & Fabric Display Galleries', type: 'retail', bounds: { minX: aisleLeft, maxX: b.x + 225, minY, maxY: b.y + 92 } },
      { id: 'dept_bldg_f0_right', floor: 0, name: 'Staff-Only Stockroom', type: 'storage', bounds: { minX: b.x + 225, maxX: aisleRight, minY, maxY: b.y + 92 } }
    );
    // Partition wall at y = b.y + 90 (150) separating Staff Stockroom on NE, keeping Left Gallery open with wide arch & Staff Door on East!
    const partY0 = b.y + 90; // 150
    const stockSplitX = b.x + 226; // 866
    addWall('dept_bldg_w_0_stock_h1', 0, stockSplitX, partY0 - 4, 22, 8);
    addWall('dept_bldg_w_0_stock_h2', 0, stockSplitX + 48, partY0 - 4, aisleRight - (stockSplitX + 48), 8);
    addWall('dept_bldg_w_0_stock_v', 0, stockSplitX - 4, minY, 8, partY0 - minY);
    addDoor('dept_bldg_door_f0_L', 0, b.x + 150, partY0, 32, 'dept_bldg_f0_left', 'Saree & Fabric Showroom', false, 'none');
    addWall('dept_bldg_w_0_gal1', 0, aisleLeft, partY0 - 4, b.x + 134 - aisleLeft, 8);
    addWall('dept_bldg_w_0_gal2', 0, b.x + 166, partY0 - 4, stockSplitX - (b.x + 166), 8);
    addDoor('dept_bldg_door_f0_R', 0, stockSplitX + 35, partY0, 26, 'dept_bldg_f0_right', 'Staff-Only Storage Room', true, 'worker');

    // Ground Floor Interactive Stations
    addBrowseStation('saravana_f0_sarees', 0, b.x + 112, b.y + 34, 'gf_sarees', '🥻', 'Saree Display Counters');
    addBrowseStation('saravana_f0_fabrics', 0, b.x + 190, b.y + 34, 'gf_fabrics', '🧵', 'Fabric Display Shelves');
    stations.push({
      id: 'dept_bldg_f0_right_act', floor: 0, x: stockSplitX + 36, y: b.y + 48, dir: 'up',
      kind: 'activity', action: 'inspect_storage', icon: '📦', label: 'Staff Storage Inventory'
    });
    furnitureColliders.push({ floor: 0, x: stockSplitX + 20, y: b.y + 24, w: 32, h: 12, prop: 'storage' });

    // South Entrance Zone: Basket Pickup (west of door), Security Checkpoint (east of door), Customer Service (mid-left), Waiting Sofa, Billing (east)
    stations.push({
      id: 'saravana_f0_basket', floor: 0, x: b.x + 136, y: b.y + 178, dir: 'down',
      kind: 'activity', action: 'basket_pickup', icon: '🧺', label: 'Shopping Basket Collection'
    });
    furnitureColliders.push({ floor: 0, x: b.x + 124, y: b.y + 158, w: 24, h: 11, prop: 'basket_rack' });

    stations.push({
      id: 'dept_bldg_pass_desk', floor: 0, x: b.x + 92, y: b.y + 130, dir: 'up',
      kind: 'activity', action: 'collect_keycard', icon: '🪪', label: 'Customer Service & Staff Pass'
    });
    furnitureColliders.push({ floor: 0, x: b.x + 76, y: b.y + 110, w: 32, h: 12, prop: 'service_desk' });

    stations.push({
      id: 'saravana_f0_wait', floor: 0, x: b.x + 96, y: b.y + 178, dir: 'down',
      kind: 'seat', icon: '🛋️', label: 'Customer Waiting Lounge'
    });

    stations.push({
      id: 'saravana_f0_security', floor: 0, x: b.x + 216, y: b.y + 178, dir: 'left',
      kind: 'activity', action: 'security_check', icon: '🛡️', label: 'Store Security Checkpoint'
    });
    furnitureColliders.push({ floor: 0, x: b.x + 204, y: b.y + 158, w: 18, h: 12, prop: 'security_gate' });

    addBilling(0, b.x + 266, b.y + 130, 'Ground Floor Billing Counter');
    signs.push(
      { floor: 0, x: midX, y: b.y + 92, text: 'MAIN TEXTILE & SAREE SHOWROOM', sub: 'வருக வருக • GROUND FLOOR' },
      { floor: 0, x: b.x + 266, y: b.y + 126, text: 'BILLING / CASH', sub: 'பில் கவுண்டர்' }
    );

    // ================= FIRST FLOOR (1) – SILK SAREES & JEWELLERY =================
    rooms.push(
      { id: 'dept_bldg_f1_lobby', floor: 1, name: 'Silk Sarees & Jewellery Atrium', type: 'retail', bounds: { minX, maxX, minY, maxY } },
      { id: 'dept_bldg_f1_left',  floor: 1, name: 'Kanchipuram & Bridal Silks', type: 'retail', bounds: { minX: aisleLeft, maxX: midX, minY, maxY: b.y + 95 } },
      { id: 'dept_bldg_f1_right', floor: 1, name: 'Jewellery & Bridal Cosmetics', type: 'retail', bounds: { minX: midX, maxX: aisleRight, minY, maxY: b.y + 95 } }
    );
    // Clean glass-trimmed Silk Vault door on 1F NE corner (locked for Staff)
    const vaultY1 = b.y + 72;
    const vaultX1 = b.x + 278;
    addWall('dept_bldg_w_1_v', 1, vaultX1 - 4, minY, 8, vaultY1 - minY);
    addWall('dept_bldg_w_1_h', 1, vaultX1 + 28, vaultY1 - 4, aisleRight - (vaultX1 + 28), 8);
    addDoor('dept_bldg_door_f1_R', 1, vaultX1 + 14, vaultY1, 26, 'dept_bldg_f1_right', 'Jewellery Vault & Staff Room', true, 'worker');
    addDoor('dept_bldg_door_f1_L', 1, b.x + 150, b.y + 94, 34, 'dept_bldg_f1_left', 'Silk Pavilion Archway', false, 'none');

    addBrowseStation('saravana_f1_silk', 1, b.x + 92, b.y + 34, 'f1_silk', '🥻', 'Kanchipuram Silk Sarees');
    addBrowseStation('saravana_f1_bridal', 1, b.x + 152, b.y + 34, 'f1_bridal', '👑', 'Wedding & Designer Sarees');
    addBrowseStation('saravana_f1_jewel', 1, b.x + 210, b.y + 34, 'f1_jewel', '📿', 'Temple Jewellery Cases');
    addBrowseStation('saravana_f1_cosmetics', 1, b.x + 258, b.y + 132, 'f1_cosmetics', '💄', 'Bridal Cosmetics & Bangles');
    stations.push({
      id: 'saravana_f1_consult', floor: 1, x: b.x + 96, y: b.y + 164, dir: 'up',
      kind: 'seat', icon: '🛋️', label: 'Bridal Consultation Seating'
    });
    addBilling(1, b.x + 186, b.y + 162, '1F Silk & Jewellery Billing Counter');
    signs.push(
      { floor: 1, x: b.x + 125, y: b.y + 20, text: 'KANCHIPURAM SILK SAREES', sub: 'காஞ்சிபுரம் பட்டுப் புடவைகள்' },
      { floor: 1, x: b.x + 225, y: b.y + 20, text: 'BRIDAL JEWELLERY & COSMETICS', sub: 'நகை & அழகுசாதனப் பிரிவு' }
    );

    // ================= SECOND FLOOR (2) – FASHION & APPAREL =================
    rooms.push(
      { id: 'dept_bldg_f2_lobby', floor: 2, name: 'Fashion & Apparel Atrium', type: 'retail', bounds: { minX, maxX, minY, maxY } },
      { id: 'dept_bldg_f2_left',  floor: 2, name: "Men's & Women's Fashion", type: 'retail', bounds: { minX: aisleLeft, maxX: midX, minY, maxY: b.y + 95 } },
      { id: 'dept_bldg_f2_right', floor: 2, name: 'Kids, Footwear & Bags', type: 'retail', bounds: { minX: midX, maxX: aisleRight, minY, maxY: b.y + 95 } }
    );
    addBrowseStation('saravana_f2_men', 2, b.x + 88, b.y + 36, 'f2_men', '👔', "Men's Formal, Casual & Kurta");
    addBrowseStation('saravana_f2_women', 2, b.x + 150, b.y + 36, 'f2_women', '👗', "Women's Fashion & Ethnic");
    addBrowseStation('saravana_f2_kids', 2, b.x + 212, b.y + 36, 'f2_kids', '🧒', "Kids' Festive & Casual");
    addBrowseStation('saravana_f2_foot', 2, b.x + 266, b.y + 36, 'f2_foot', '👜', 'Footwear, Handbags & Accessories');
    stations.push({
      id: 'saravana_f2_fitting', floor: 2, x: b.x + 102, y: b.y + 162, dir: 'up',
      kind: 'activity', action: 'fitting_mirror', icon: '🪞', label: 'Changing Rooms & Trial Mirrors'
    });
    furnitureColliders.push({ floor: 2, x: b.x + 82, y: b.y + 136, w: 38, h: 14, prop: 'fitting_booth' });
    stations.push({
      id: 'saravana_f2_seat', floor: 2, x: b.x + 164, y: b.y + 166, dir: 'down',
      kind: 'seat', icon: '🛋️', label: 'Apparel Lounge Bench'
    });
    addBilling(2, b.x + 246, b.y + 156, '2F Fashion Billing Counter');
    signs.push(
      { floor: 2, x: b.x + 118, y: b.y + 20, text: "MEN'S & WOMEN'S FASHION", sub: 'ஆண்கள் & பெண்கள் ஆடையகம்' },
      { floor: 2, x: b.x + 240, y: b.y + 20, text: 'KIDS • FOOTWEAR • HANDBAGS', sub: 'குழந்தைகள் & காலணிகள்' }
    );

    // ================= THIRD FLOOR (3) – HOME & LIFESTYLE =================
    rooms.push(
      { id: 'dept_bldg_f3_lobby', floor: 3, name: 'Home & Lifestyle Showroom', type: 'retail', bounds: { minX, maxX, minY, maxY } },
      { id: 'dept_bldg_f3_left',  floor: 3, name: 'Kitchen, Cookware & Decor', type: 'retail', bounds: { minX: aisleLeft, maxX: midX, minY, maxY: b.y + 95 } },
      { id: 'dept_bldg_f3_right', floor: 3, name: 'Electronics & Furniture', type: 'retail', bounds: { minX: midX, maxX: aisleRight, minY, maxY: b.y + 95 } }
    );
    addBrowseStation('saravana_f3_kitchen', 3, b.x + 92, b.y + 36, 'f3_kitchen', '🥣', 'Kitchen Appliances & Cookware');
    addBrowseStation('saravana_f3_decor', 3, b.x + 154, b.y + 36, 'f3_decor', '🪔', 'Home Decor & Lighting');
    addBrowseStation('saravana_f3_elec', 3, b.x + 216, b.y + 36, 'f3_elec', '📺', 'Electronics & Smart TVs');
    addBrowseStation('saravana_f3_furn', 3, b.x + 266, b.y + 36, 'f3_furn', '🛋️', 'Furniture & Bedding Gallery');
    stations.push({
      id: 'saravana_f3_demo_seat', floor: 3, x: b.x + 116, y: b.y + 162, dir: 'up',
      kind: 'seat', icon: '🛋️', label: 'Living Room Demo Sofa'
    });
    addBilling(3, b.x + 246, b.y + 156, '3F Home & Electronics Billing Counter');
    signs.push(
      { floor: 3, x: b.x + 122, y: b.y + 20, text: 'KITCHENWARE & HOME DECOR', sub: 'சமையல் & வீட்டு அலங்காரம்' },
      { floor: 3, x: b.x + 240, y: b.y + 20, text: 'ELECTRONICS & FURNITURE', sub: 'மின்னணு & பர்னிச்சர்' }
    );

    // ================= ROOFTOP (4) – RESTAURANT & RELAXATION =================
    rooms.push(
      { id: 'dept_bldg_f4_roof', floor: 4, name: 'Rooftop Terrace Restaurant & Skyline Lounge', type: 'restaurant', bounds: { minX, maxX, minY, maxY } }
    );
    addBrowseStation('saravana_f4_food', 4, b.x + 116, b.y + 36, 'f4_restaurant', '🍛', 'Rooftop Restaurant & Tiffin Counter');
    stations.push(
      { id: 'saravana_f4_dine1', floor: 4, x: b.x + 106, y: b.y + 124, dir: 'down', kind: 'seat', icon: '🍽️', label: 'Terrace Dining Table 1' },
      { id: 'saravana_f4_dine2', floor: 4, x: b.x + 178, y: b.y + 124, dir: 'down', kind: 'seat', icon: '🍽️', label: 'Terrace Dining Table 2' },
      { id: 'saravana_f4_dine3', floor: 4, x: b.x + 248, y: b.y + 124, dir: 'down', kind: 'seat', icon: '🍽️', label: 'Terrace Dining Table 3' },
      { id: 'dept_bldg_roof_view', floor: 4, x: midX, y: b.y + 174, dir: 'down', kind: 'activity', action: 'rooftop_view', icon: '🌃', label: 'Chennai Skyline Observation Rail' }
    );
    furnitureColliders.push(
      { floor: 4, x: b.x + 96, y: b.y + 102, w: 20, h: 14, prop: 'dining_table' },
      { floor: 4, x: b.x + 168, y: b.y + 102, w: 20, h: 14, prop: 'dining_table' },
      { floor: 4, x: b.x + 238, y: b.y + 102, w: 20, h: 14, prop: 'dining_table' }
    );
    signs.push(
      { floor: 4, x: midX, y: b.y + 20, text: 'SARAVANA TERRACE RESTAURANT', sub: 'சரவணா மொட்டை மாடி உணவகம்' }
    );

    return {
      rooms,
      walls,
      doors,
      furnitureColliders,
      stations,
      signs,
      baseY,
      floorHeight: flH
    };
  }

  function createSaravanaNPCs() {
    // Store employees & busy shoppers strictly scoped inside Saravana Stores (no botGroup so city 110-bot count is unchanged!)
    const bx = 640, by = 60, floorH = 34, baseY = 2.6;
    const makeStoreNpc = (opts) => ({
      id: opts.id,
      name: opts.name,
      role: opts.role,
      roleType: opts.roleType,
      storeBldgId: BUILDING_ID,
      buildingId: BUILDING_ID,
      floor: opts.floor,
      elevation: Math.round((baseY + opts.floor * floorH) * 100) / 100,
      gender: opts.gender,
      ageGroup: opts.ageGroup || 'adult',
      vehicle: 'none',
      x: opts.patrol[0].x,
      y: opts.patrol[0].y,
      dir: opts.dir || 'down',
      outfit: opts.outfit,
      hairStyle: opts.hairStyle || (opts.gender === 'female' ? 'bob' : 'short'),
      hairColor: opts.hairColor || '#1e293b',
      accentColor: opts.accentColor || '#f472b6',
      accessory: opts.accessory || 'none',
      workAction: opts.workAction || 'shopping',
      speed: opts.speed || 44,
      workPauseMs: opts.workPauseMs || 2600,
      patrol: opts.patrol,
      lines: opts.lines
    });

    return [
      // Ground Floor Staff
      makeStoreNpc({
        id: 'saravana_sec_0',
        name: 'Officer Muthu',
        role: 'Store Security',
        roleType: 'police',
        floor: 0,
        gender: 'male',
        outfit: 'police',
        accessory: 'police_cap',
        accentColor: '#38bdf8',
        speed: 36,
        workPauseMs: 3200,
        patrol: [
          { x: bx + 224, y: by + 186 },
          { x: bx + 206, y: by + 186 }
        ],
        lines: [
          'Welcome to Saravana Stores! Bags are scanned cleanly at entrance security.',
          'Staff-only stockrooms require a Customer Service pass or worker badge.'
        ]
      }),
      makeStoreNpc({
        id: 'saravana_cashier_0',
        name: 'Priyadharshini',
        role: 'Store Cashier',
        roleType: 'market_vendor',
        floor: 0,
        gender: 'female',
        outfit: 'cafe',
        accentColor: '#f472b6',
        speed: 22,
        workPauseMs: 4200,
        patrol: [
          { x: bx + 266, y: by + 114 },
          { x: bx + 258, y: by + 114 }
        ],
        lines: [
          'Press [E] at any Billing Counter with your basket to complete payment!',
          'We accept instant digital wallet checkout across all 4 shopping floors.'
        ]
      }),
      makeStoreNpc({
        id: 'saravana_mgr_0',
        name: 'Subramanian',
        role: 'Store Manager',
        roleType: 'arcade',
        floor: 0,
        gender: 'male',
        outfit: 'techwear',
        accessory: 'glasses',
        accentColor: '#facc15',
        speed: 40,
        workPauseMs: 3400,
        patrol: [
          { x: bx + 94, y: by + 148 },
          { x: bx + 170, y: by + 148 },
          { x: bx + 236, y: by + 148 }
        ],
        lines: [
          'Welcome! Explore 5 grand levels: Ground Textiles, 1F Silk/Jewels, 2F Fashion, 3F Home & Rooftop Dining!',
          'Speak to Naveen outside or browse any showroom display with [E].'
        ]
      }),
      makeStoreNpc({
        id: 'saravana_cleaner_0',
        name: 'Selvi',
        role: 'Cleaning Staff',
        roleType: 'sweeper',
        floor: 0,
        gender: 'female',
        outfit: 'worker',
        workAction: 'sweep',
        accentColor: '#22c55e',
        speed: 46,
        workPauseMs: 2200,
        patrol: [
          { x: bx + 84, y: by + 162 },
          { x: bx + 252, y: by + 162 },
          { x: bx + 252, y: by + 188 },
          { x: bx + 84, y: by + 188 }
        ],
        lines: [
          'Keeping the Saravana Stores marble floors sparkling clean for shoppers!'
        ]
      }),
      // First Floor Sales & Cashier
      makeStoreNpc({
        id: 'saravana_sales_1',
        name: 'Kalaiarasi',
        role: 'Silk Specialist',
        roleType: 'market_vendor',
        floor: 1,
        gender: 'female',
        outfit: 'yukata',
        accessory: 'ribbon',
        accentColor: '#eab308',
        speed: 42,
        workPauseMs: 3000,
        patrol: [
          { x: bx + 98, y: by + 64 },
          { x: bx + 158, y: by + 64 },
          { x: bx + 216, y: by + 64 }
        ],
        lines: [
          'Welcome to 1F! Our Kanchipuram Korvai Silks and Temple Jewellery are Silk-Mark certified!',
          'Try pressing [E] in front of any glass showcase to inspect prices and add to basket.'
        ]
      }),
      makeStoreNpc({
        id: 'saravana_cashier_1',
        name: 'Vasantha',
        role: '1F Cashier',
        roleType: 'market_vendor',
        floor: 1,
        gender: 'female',
        outfit: 'cafe',
        accentColor: '#f59e0b',
        speed: 20,
        workPauseMs: 4200,
        patrol: [
          { x: bx + 186, y: by + 144 },
          { x: bx + 178, y: by + 144 }
        ],
        lines: [
          'Ready to gift-wrap your wedding sarees and jewellery! Approach the Billing Counter with [E].'
        ]
      }),
      // Second Floor Fashion Sales
      makeStoreNpc({
        id: 'saravana_sales_2',
        name: 'Praveen',
        role: 'Fashion Advisor',
        roleType: 'market_vendor',
        floor: 2,
        gender: 'male',
        outfit: 'hoodie',
        accentColor: '#38bdf8',
        speed: 46,
        workPauseMs: 2800,
        patrol: [
          { x: bx + 92, y: by + 66 },
          { x: bx + 258, y: by + 66 },
          { x: bx + 258, y: by + 130 },
          { x: bx + 132, y: by + 130 }
        ],
        lines: [
          'Second Floor has fresh Men’s Blazers, Women’s Anarkalis, Kids Pattu Pavadai & Footwear!',
          'You can test styles at the Changing Rooms & Trial Mirrors nearby.'
        ]
      }),
      // Third Floor Home & Appliances Sales
      makeStoreNpc({
        id: 'saravana_sales_3',
        name: 'Raghavan',
        role: 'Electronics Specialist',
        roleType: 'technician',
        floor: 3,
        gender: 'male',
        outfit: 'worker',
        accentColor: '#38bdf8',
        speed: 44,
        workPauseMs: 2800,
        patrol: [
          { x: bx + 96, y: by + 66 },
          { x: bx + 256, y: by + 66 },
          { x: bx + 216, y: by + 132 }
        ],
        lines: [
          'Check out our South Indian Wet Grinders, Brass Lamps, 4K TVs & Teakwood Furniture!',
          'Press [E] at any home appliance shelf to compare prices.'
        ]
      }),
      // Fourth Floor Rooftop Restaurant Chef
      makeStoreNpc({
        id: 'saravana_chef_4',
        name: 'Chef Annadurai',
        role: 'Rooftop Chef',
        roleType: 'chef',
        floor: 4,
        gender: 'male',
        outfit: 'chef',
        accessory: 'headband',
        accentColor: '#fb7185',
        speed: 28,
        workPauseMs: 3600,
        patrol: [
          { x: bx + 114, y: by + 62 },
          { x: bx + 144, y: by + 62 }
        ],
        lines: [
          'Vanakkam to the Rooftop Restaurant! Fresh Ghee Roast Dosa, Biryani & Jigarthanda served hot!',
          'Press [E] at the food counter to order a meal and dine with Chennai skyline views.'
        ]
      }),
      // Simulated Browsing Customers across floors (stay in clear showroom aisles!)
      makeStoreNpc({
        id: 'saravana_cust_1',
        name: 'Meera (Shopper)',
        role: 'Customer',
        roleType: 'civilian',
        floor: 0,
        gender: 'female',
        outfit: 'yukata',
        accentColor: '#ec4899',
        speed: 42,
        workPauseMs: 2400,
        patrol: [
          { x: bx + 148, y: by + 162 },
          { x: bx + 150, y: by + 62 },
          { x: bx + 190, y: by + 62 },
          { x: bx + 266, y: by + 148 }
        ],
        lines: ['Comparing the Madurai Sungudi and Chettinad cotton sarees — such bright colors!']
      }),
      makeStoreNpc({
        id: 'saravana_cust_2',
        name: 'Sathish (Shopper)',
        role: 'Customer',
        roleType: 'civilian',
        floor: 1,
        gender: 'male',
        outfit: 'cafe',
        accentColor: '#fbbf24',
        speed: 40,
        workPauseMs: 2600,
        patrol: [
          { x: bx + 96, y: by + 132 },
          { x: bx + 92, y: by + 64 },
          { x: bx + 210, y: by + 64 },
          { x: bx + 186, y: by + 178 }
        ],
        lines: ['Picking out a Kanchipuram wedding silk saree and temple necklace upstairs!']
      }),
      makeStoreNpc({
        id: 'saravana_cust_3',
        name: 'Divya & Kutti (Shopper)',
        role: 'Customer',
        roleType: 'civilian',
        floor: 2,
        gender: 'female',
        outfit: 'hoodie',
        accentColor: '#a855f7',
        speed: 44,
        workPauseMs: 2500,
        patrol: [
          { x: bx + 92, y: by + 66 },
          { x: bx + 212, y: by + 66 },
          { x: bx + 132, y: by + 166 },
          { x: bx + 246, y: by + 170 }
        ],
        lines: ['Love the Men’s, Women’s & Kids collection on the Second Floor!']
      }),
      makeStoreNpc({
        id: 'saravana_cust_4',
        name: 'Gopal (Shopper)',
        role: 'Customer',
        roleType: 'civilian',
        floor: 3,
        gender: 'male',
        outfit: 'techwear',
        accentColor: '#38bdf8',
        speed: 38,
        workPauseMs: 3000,
        patrol: [
          { x: bx + 92, y: by + 66 },
          { x: bx + 216, y: by + 66 },
          { x: bx + 266, y: by + 126 },
          { x: bx + 116, y: by + 140 }
        ],
        lines: ['Testing out the 4K Smart TV and brass lamps on the Home & Lifestyle floor!']
      }),
      makeStoreNpc({
        id: 'saravana_cust_5',
        name: 'Anitha (Diner)',
        role: 'Customer',
        roleType: 'civilian',
        floor: 4,
        gender: 'female',
        outfit: 'seifuku',
        accentColor: '#34d399',
        speed: 36,
        workPauseMs: 3400,
        patrol: [
          { x: bx + 116, y: by + 64 },
          { x: bx + 178, y: by + 124 },
          { x: bx + 248, y: by + 124 },
          { x: bx + 170, y: by + 168 }
        ],
        lines: ['The breeze and city skyline view from the Saravana Rooftop Restaurant is unbeatable!']
      })
    ];
  }

  return {
    BUILDING_ID,
    FLOOR_NAMES,
    DEPARTMENTS,
    PRODUCT_BY_ID,
    buildSaravanaInteriorLayout,
    createSaravanaNPCs
  };
}));
