// ============================================================================
// Royal Protocol Portal — data layer
// Dictionaries, role/status maps, location hierarchy and seed records.
// ============================================================================

export type Lang = 'en' | 'ar'

// 4-tier role model (per operations review):
// viewer = read-only · officer = execute/move/request · supervisor = place & approve · admin = users + full oversight
export type RoleKey = 'viewer' | 'officer' | 'supervisor' | 'admin'

export type Screen =
  | 'login'
  | 'dashboard'
  | 'catalog'
  | 'item'
  | 'categories'
  | 'locations'
  | 'inbound'
  | 'outbound'
  | 'transfers'
  | 'audit'
  | 'reports'
  | 'system'

export type FlowKey = 'inbound' | 'outbound' | 'transfers'

export type ItemStatus = 'in_storage' | 'partly_checked_out' | 'checked_out' | 'out_of_stock' | 'in_transit' | 'maintenance'

export type RequestType = 'store' | 'retrieve' | 'transfer'

export type RequestStatus = 'pending' | 'approved' | 'fulfilled' | 'rejected'

export type AuditKind = 'request' | 'approval' | 'movement' | 'rejection' | 'writeoff'

export type LocType = 'dry' | 'temp'

export type StorageType = 'warehouse' | 'portable'

export interface RoleMeta {
  initials: string
  tint: string
  color: string
  en: string
  ar: string
  userEn: string
  userAr: string
  scopeEn: string
  scopeAr: string
}

export interface Batch {
  code: string
  qty: number
  expiry: string | null
  received: string
}

export interface Item {
  id: string
  qty: number
  lot: boolean
  nameEn: string
  nameAr: string
  cat: string
  status: ItemStatus
  loc: string
  custEn: string
  custAr: string
  descEn: string
  descAr: string
  last: string
  images?: string[]
  expiry?: string | null
  batches?: Batch[]
}

export interface NewProduct {
  nameEn: string
  nameAr: string
  cat: string
  desc?: string
  images?: string[]
  expiry?: string | null
}

export interface PortalRequest {
  id: string
  type: RequestType
  itemId: string | null
  qty: number
  fromLoc?: string
  toLoc?: string
  expiry?: string | null
  txnDate?: string
  newProduct?: NewProduct
  role: RoleKey
  status: RequestStatus
  createdAt: string
}

export interface AuditEntry {
  id: number
  time: string
  actor: string
  role: RoleKey
  kind: AuditKind
  en: string
  ar: string
  itemId: string | null
}

export interface Notif {
  id: number
  textEn: string
  textAr: string
  time: string
  read: boolean
  kind: string
  role: RoleKey
}

export interface LocMeta {
  siteId: string
  zone: string
  zoneAr: string
  unit: string
  unitAr: string
  type: LocType
}

export interface Site {
  id: string
  en: string
  ar: string
  metaEn: string
  metaAr: string
  cityEn: string
  cityAr: string
}

export interface PortableUnit {
  tag: string
  nameEn: string
  nameAr: string
  sizeEn: string
  sizeAr: string
  type: LocType
  cityEn: string
  cityAr: string
  rentedEn: string
  rentedAr: string
}

export interface PortalUser {
  id: string
  nameEn: string
  nameAr: string
  email: string
  role: RoleKey
  status: 'active' | 'invited' | 'inactive'
  initials: string
}

// ---- accent palette --------------------------------------------------------
export const ACCENT = '#00AEEF'
export const ACCENT_DARK = '#008FC7'

// ---- translation dictionary ------------------------------------------------
export const DICT: Record<Lang, Record<string, string>> = {
  en: {
    appSub: 'Inventory Management System',
    govSecure: 'Government-grade · Fully audited',
    loginHeadline: 'One system of record for every item in custody.',
    loginSub:
      'Browse, request, move and track every protocol asset — with an immutable trail behind every action.',
    statItems: 'Items tracked',
    statAudited: 'Movements audited',
    statSites: 'Sites',
    loginFooter: 'A WheeKeep Inventory Management platform',
    signIn: 'Sign in',
    chooseRole: 'Select your role to enter the demo environment.',
    authNote: 'Single sign-on through the Odoo identity provider.',
    back: 'Back',
    demo: 'DEMO',
    continueAs: 'Continue as this role',
    emailTitle: 'Enter your email',
    emailSub: 'We’ll send a one-time verification code to confirm it’s you.',
    emailLabel: 'Work email',
    emailPlaceholder: 'name@rp.gov.sa',
    emailInvalid: 'Enter a valid email address.',
    continue: 'Continue',
    otpTitle: 'Two-step verification',
    otpSentTo: 'Enter the 6-digit code sent to',
    otpVerify: 'Verify & continue',
    otpResend: 'Resend code',
    otpResendIn: 'Resend in',
    otpInvalid: 'Incorrect code. Please try again.',
    companyTitle: 'Choose a company',
    companyLabel: 'Company',
    companySub: 'Your account has access to more than one company. Select the one you want to work in.',
    otpDemoHint: 'Use code',
    navDashboard: 'Dashboard',
    navCatalog: 'Catalog',
    navCategories: 'Categories',
    categoriesSub: 'Product categories used across the catalogue.',
    addCategory: 'Add category',
    categoryName: 'Category name',
    categoryNamePlaceholder: 'e.g. Textiles',
    tracksExpiry: 'Tracks expiry',
    noExpiry: 'No expiry',
    trackExpiryLabel: 'Track expiry dates',
    createCategory: 'Create category',
    navInbound: 'Inbound / Check-In',
    navOutbound: 'Outbound / Check-Out',
    navTransfers: 'Transfers',
    navLocations: 'Locations',
    navMovements: 'Movements',
    navRequests: 'Requests',
    navAudit: 'Audit Trail',
    navReports: 'Reports',
    navSystem: 'System',
    signedInAs: 'Signed in as',
    switchRole: 'Switch role (demo)',
    signOut: 'Sign out',
    search: 'Search items, tags, categories…',
    notifications: 'Notifications',
    markRead: 'Mark all read',
    noNotif: 'No notifications',
    viewAll: 'View all',
    recentActivity: 'Recent activity',
    allClear: 'All clear — nothing needs your attention.',
    catalogAll: 'All',
    catalogCount: 'items in your scope',
    noResults: 'No items match your search.',
    colItem: 'Item',
    colStatus: 'Status',
    colQty: 'Qty on hand',
    colStorage: 'Storage',
    colCity: 'City',
    colDate: 'Date',
    txnDate: 'Transaction date',
    fromDate: 'From date',
    toDate: 'To date',
    city: 'City',
    allCities: 'All cities',
    stAll: 'All storage',
    stWarehouse: 'Warehouse',
    stPortable: 'Portable',
    portableTitle: 'Portable Storage',
    portableSub: 'Units rented from WheeKeep — tap a unit to view its inventory.',
    rentedUnit: 'Rented unit',
    storageType: 'Storage type',
    emptyUnit: 'Empty',
    locTypeDry: 'Dry',
    locTypeTemp: 'Temperature controlled',
    newLocation: 'New location',
    createLocation: 'Create location',
    site: 'Site',
    zone: 'Zone',
    shelfUnit: 'Shelf / unit',
    newSite: 'New site',
    existingSite: 'Existing site',
    siteName: 'Site name',
    zonePlaceholder: 'e.g. Zone D — Cold Store',
    unitPlaceholder: 'e.g. Shelf D-01',
    viewInventory: 'View inventory',
    add: 'Add',
    addSite: 'Add site',
    addZone: 'Add zone',
    addShelf: 'Add shelf',
    expiryDate: 'Expiry date',
    expiryRequired: 'Expiry date is required for food & beverages.',
    expires: 'Expires',
    expired: 'Expired',
    expiringSoon: 'Expiring soon',
    ok: 'OK',
    lotsTitle: 'Lots & expiry',
    stockByLocation: 'Stock by location',
    colLot: 'Lot',
    colReceived: 'Received',
    lotsNote: 'Each check-in adds a new lot; outbound consumes earliest-expiry first.',
    expiringTitle: 'Expiring soon',
    colRequest: 'Request',
    colReqQty: 'Req. qty',
    productName: 'Product name',
    productNamePlaceholder: 'e.g. Ceremonial Banner',
    quantity: 'Quantity',
    fromLocation: 'From location',
    toLocation: 'To location',
    fromCity: 'From city',
    toCity: 'To city',
    availableAt: 'Available at this location',
    onHand: 'on hand',
    noItemsHere: 'No items available at this location.',
    maxExceeded: 'Cannot exceed quantity on hand.',
    routeArrow: '→',
    newProductBadge: 'New product',
    modeNew: 'New product',
    modeExisting: 'Existing item',
    restockNote: 'Adds to the item’s quantity on hand.',
    description: 'Description',
    descPlaceholder: 'Identifying details, provenance, handling notes…',
    photos: 'Photos',
    addPhoto: 'Add',
    barcode: 'Barcode',
    printBarcode: 'Print barcode',
    uploadPhotos: 'Upload photos',
    takePhoto: 'Take photo',
    chooseFiles: 'Choose files',
    upload: 'Upload',
    photosUploaded: 'Photos uploaded',
    currentPhotos: 'Current photos',
    locationDetails: 'Location details',
    locationDetailsPlaceholder: 'e.g. Top shelf, left side, behind the blue boxes',
    remove: 'Remove',
    optional: 'optional',
    serialNumber: 'Serial number',
    colorLabel: 'Color',
    lotNumber: 'Lot number',
    lotExpiry: 'Lot expiry',
    shelf: 'Shelf',
    portableStorageLabel: 'Portable storage',
    qtyOnHand: 'Quantity on hand',
    assetType: 'Asset type',
    trackedAsset: 'Tracked asset',
    lot: 'Lot / set',
    flowPending: 'Pending',
    flowApproved: 'Approved',
    flowFulfilled: 'Fulfilled',
    flowTotal: 'Total',
    backToCatalog: 'Back to catalog',
    location: 'Location',
    custodian: 'Custodian',
    category: 'Category',
    lastMovement: 'Last movement',
    raiseRequest: 'Raise request',
    recordMovement: 'Record movement',
    fullHistory: 'Full history',
    itemActivity: 'Item activity',
    noActivity: 'No recorded activity yet.',
    locationsSub: 'Site → zone → unit hierarchy across all facilities.',
    items: 'items',
    movementsSub: 'Check items in, out, or transfer between locations.',
    selectItem: 'Item',
    fromShelf: 'From shelf',
    toSite: 'To site',
    toShelf: 'To shelf',
    transferNote: 'Note (optional)',
    transferNotePlaceholder: 'e.g. Moving to climate-controlled zone for the summit',
    checkIn: 'Check in',
    checkOut: 'Check out',
    transfer: 'Transfer',
    destination: 'Destination location',
    issuedTo: 'Issue to',
    movementAuditNote: 'Every movement is written to the immutable audit trail in Odoo.',
    recentMovements: 'Recent movements',
    noMovements: 'No movements recorded yet.',
    requestsSub: 'Track every request from creation to fulfilment.',
    noRequests: 'No requests yet.',
    stepRaised: 'Raised',
    stepApproved: 'Approved',
    stepFulfilled: 'Fulfilled',
    stepRejected: 'Rejected',
    approve: 'Approve',
    reject: 'Reject',
    fulfil: 'Mark fulfilled',
    auditSub: 'Immutable record of who did what, when — across the whole portfolio.',
    immutable: 'Immutable · server-enforced',
    colTime: 'Time',
    colActor: 'Actor',
    colAction: 'Action',
    colType: 'Type',
    systemSub: 'User, role and platform configuration.',
    usersRoles: 'Users & roles',
    systemSettings: 'Platform settings',
    addUser: 'Add user',
    fullName: 'Full name',
    fullNamePlaceholder: 'e.g. Mona Al-Salem',
    mobileLabel: 'Mobile number',
    mobilePlaceholder: 'e.g. +966 5X XXX XXXX',
    colMobile: 'Mobile',
    roleLabel: 'Role',
    createUser: 'Create user',
    saveChanges: 'Save changes',
    edit: 'Edit',
    delete: 'Delete',
    save: 'Save',
    confirmDelete: 'Delete this? This cannot be undone.',
    deleted: 'Deleted',
    updated: 'Updated',
    editUser: 'Edit',
    userUpdated: 'User updated',
    userActivated: 'User activated',
    userDeactivated: 'User deactivated',
    userAdded: 'User invited',
    active: 'Active',
    inactive: 'Inactive',
    invited: 'Invited',
    requestType: 'Request type',
    reason: 'Reason / notes',
    reasonPlaceholder: 'Add context for the approver…',
    cancel: 'Cancel',
    submitRequest: 'Submit request',
    kRequest: 'Request',
    kApproval: 'Approval',
    kMovement: 'Movement',
    kRejection: 'Rejection',
    kWriteoff: 'Write-off',
    typeRetrieve: 'Retrieve',
    typeStore: 'Store',
    typeTransfer: 'Transfer',
    inboundTitle: 'Inbound / Check-In',
    inboundSub: 'Items being received into custody and stored.',
    newInbound: 'New check-in',
    outboundTitle: 'Outbound / Check-Out',
    outboundSub: 'Items being retrieved and issued out of storage.',
    newOutbound: 'New check-out',
    transfersTitle: 'Transfers',
    transfersSub: 'Items moving between sites, zones and units.',
    newTransfer: 'New transfer',
    destLocation: 'Destination location',
    issueTo: 'Issue to',
    sourceItem: 'Item',
    colProductIn: 'Product',
    colTargetLoc: 'Store at',
    colIssueFrom: 'From location',
    colRoute: 'Route',
    // dashboard stats
    statTotalInventory: 'Total inventory',
    statWarehouseInv: 'Warehouse inventory',
    statPortableInv: 'Portable inventory',
    statWarehouses: 'Number of warehouses',
    statPortableUnits: 'Number of portable storage',
    statPending: 'Pending requests',
    inScope: 'in your scope',
    fixedStorage: 'fixed storage',
    insideUnits: 'inside units',
    sitesNote: 'depots & annexes',
    rentedNote: 'rented from WheeKeep',
    awaitingAction: 'awaiting action',
    pendingRequests: 'Pending requests',
    awaitingApproval: 'Awaiting your approval',
    readyToFulfil: 'Ready to fulfil',
    // charts
    chartByCategory: 'Inventory by category',
    chartByStatus: 'Requests by status',
    chartStorageSplit: 'Storage split',
    // write-off
    writeOff: 'Write off',
    writeOffTitle: 'Write off inventory',
    writeOffSub: 'Permanently dispose of units. Logged to the audit trail.',
    writeOffQty: 'Quantity to write off',
    confirmWriteOff: 'Confirm write-off',
    writeOffDone: 'Inventory written off',
    // reports
    reportsTitle: 'Reports',
    reportsSub: 'Extract data from any section — filtered, in Arabic or English.',
    dataset: 'Dataset',
    dsInventory: 'Inventory',
    dsRequests: 'Requests',
    dsAudit: 'Audit trail',
    dsWriteoffs: 'Write-offs',
    exportCsv: 'Export CSV',
    print: 'Print',
    records: 'records',
    reportPreview: 'Preview',
    allTypes: 'All types',
    allStatuses: 'All statuses',
    allCategories: 'All categories',
    allKinds: 'All kinds',
    noData: 'No records match the selected filters.',
  },
  ar: {
    appSub: 'نظام إدارة المخزون',
    govSecure: 'بمعايير حكومية · مدقّق بالكامل',
    loginHeadline: 'نظام واحد لتسجيل كل صنف في العهدة.',
    loginSub:
      'تصفّح واطلب وانقل وتتبّع كل أصول البروتوكول — مع سجل غير قابل للتعديل خلف كل إجراء.',
    statItems: 'صنف متتبَّع',
    statAudited: 'حركة مدقّقة',
    statSites: 'مواقع',
    loginFooter: 'منصّة WheeKeep لإدارة المخزون',
    signIn: 'تسجيل الدخول',
    chooseRole: 'اختر دورك للدخول إلى بيئة العرض.',
    authNote: 'دخول موحّد عبر مزوّد الهوية أودو.',
    back: 'رجوع',
    demo: 'عرض',
    continueAs: 'المتابعة بهذا الدور',
    emailTitle: 'أدخل بريدك الإلكتروني',
    emailSub: 'سنرسل رمز تحقق لمرة واحدة للتأكد من هويتك.',
    emailLabel: 'البريد الرسمي',
    emailPlaceholder: 'name@rp.gov.sa',
    emailInvalid: 'أدخل بريدًا إلكترونيًا صالحًا.',
    continue: 'متابعة',
    otpTitle: 'التحقق بخطوتين',
    otpSentTo: 'أدخل الرمز المكوّن من 6 أرقام المُرسَل إلى',
    otpVerify: 'تحقّق وتابِع',
    otpResend: 'إعادة إرسال الرمز',
    otpResendIn: 'إعادة الإرسال خلال',
    otpInvalid: 'رمز غير صحيح. حاول مجددًا.',
    companyTitle: 'اختر الشركة',
    companyLabel: 'الشركة',
    companySub: 'حسابك مرتبط بأكثر من شركة. اختر الشركة التي تريد العمل عليها.',
    otpDemoHint: 'استخدم الرمز',
    navDashboard: 'لوحة المعلومات',
    navCatalog: 'الأصناف',
    navCategories: 'الفئات',
    categoriesSub: 'فئات المنتجات المستخدمة عبر الأصناف.',
    addCategory: 'إضافة فئة',
    categoryName: 'اسم الفئة',
    categoryNamePlaceholder: 'مثال: منسوجات',
    tracksExpiry: 'يتتبّع الانتهاء',
    noExpiry: 'بدون انتهاء',
    trackExpiryLabel: 'تتبّع تواريخ الانتهاء',
    createCategory: 'إنشاء فئة',
    navInbound: 'الوارد / الاستلام',
    navOutbound: 'الصادر/التسليم',
    navTransfers: 'التحويلات',
    navLocations: 'المواقع',
    navMovements: 'الحركات',
    navRequests: 'الطلبات',
    navAudit: 'سجل التدقيق',
    navReports: 'التقارير',
    navSystem: 'النظام',
    signedInAs: 'تم الدخول باسم',
    switchRole: 'تبديل الدور (عرض)',
    signOut: 'تسجيل الخروج',
    search: 'ابحث عن الأصناف أو الوسوم أو الفئات…',
    notifications: 'الإشعارات',
    markRead: 'تحديد الكل كمقروء',
    noNotif: 'لا توجد إشعارات',
    viewAll: 'عرض الكل',
    recentActivity: 'النشاط الأخير',
    allClear: 'كل شيء مكتمل — لا شيء يتطلب انتباهك.',
    catalogAll: 'الكل',
    catalogCount: 'صنف ضمن نطاقك',
    noResults: 'لا توجد أصناف مطابقة لبحثك.',
    colItem: 'الصنف',
    colStatus: 'الحالة',
    colQty: 'الكمية المتوفرة',
    colStorage: 'التخزين',
    colCity: 'المدينة',
    colDate: 'التاريخ',
    txnDate: 'تاريخ العملية',
    fromDate: 'من تاريخ',
    toDate: 'إلى تاريخ',
    city: 'المدينة',
    allCities: 'كل المدن',
    stAll: 'كل أنواع التخزين',
    stWarehouse: 'المستودع',
    stPortable: 'وحدة متنقلة',
    portableTitle: 'التخزين المتنقل',
    portableSub: 'وحدات مستأجرة من ويكيب — انقر على وحدة لعرض مخزونها.',
    rentedUnit: 'وحدة مستأجرة',
    storageType: 'نوع التخزين',
    emptyUnit: 'فارغة',
    locTypeDry: 'جاف',
    locTypeTemp: 'متحكم بالحرارة',
    newLocation: 'موقع جديد',
    createLocation: 'إنشاء موقع',
    site: 'الموقع',
    zone: 'المنطقة',
    shelfUnit: 'الرف / الوحدة',
    newSite: 'موقع جديد',
    existingSite: 'موقع قائم',
    siteName: 'اسم الموقع',
    zonePlaceholder: 'مثال: المنطقة D — التخزين البارد',
    unitPlaceholder: 'مثال: رف D-01',
    viewInventory: 'عرض المخزون',
    add: 'إضافة',
    addSite: 'إضافة موقع',
    addZone: 'إضافة منطقة',
    addShelf: 'إضافة رف',
    expiryDate: 'تاريخ الانتهاء',
    expiryRequired: 'تاريخ الانتهاء مطلوب للأطعمة والمشروبات.',
    expires: 'ينتهي',
    expired: 'منتهٍ',
    expiringSoon: 'شارفت على الانتهاء',
    ok: 'ساري',
    lotsTitle: 'الدفعات والانتهاء',
    stockByLocation: 'المخزون حسب الموقع',
    colLot: 'الدفعة',
    colReceived: 'الاستلام',
    lotsNote: 'كل استلام يضيف دفعة جديدة، والتسليم يستهلك الأقرب انتهاءً أولاً.',
    expiringTitle: 'شارفت على الانتهاء',
    colRequest: 'الطلب',
    colReqQty: 'الكمية المطلوبة',
    productName: 'اسم المنتج',
    productNamePlaceholder: 'مثال: راية احتفالية',
    quantity: 'الكمية',
    fromLocation: 'من موقع',
    toLocation: 'إلى موقع',
    fromCity: 'من مدينة',
    toCity: 'إلى مدينة',
    availableAt: 'المتوفر في هذا الموقع',
    onHand: 'متوفر',
    noItemsHere: 'لا توجد أصناف متوفرة في هذا الموقع.',
    maxExceeded: 'لا يمكن تجاوز الكمية المتوفرة.',
    routeArrow: '←',
    newProductBadge: 'منتج جديد',
    modeNew: 'منتج جديد',
    modeExisting: 'صنف موجود',
    restockNote: 'يُضاف إلى الكمية المتوفرة للصنف.',
    description: 'الوصف',
    descPlaceholder: 'تفاصيل تعريفية، المصدر، ملاحظات التعامل…',
    photos: 'الصور',
    addPhoto: 'إضافة',
    barcode: 'الباركود',
    printBarcode: 'طباعة الباركود',
    uploadPhotos: 'رفع الصور',
    takePhoto: 'التقاط صورة',
    chooseFiles: 'اختيار ملفات',
    upload: 'رفع',
    photosUploaded: 'تم رفع الصور',
    currentPhotos: 'الصور الحالية',
    locationDetails: 'تفاصيل الموقع',
    locationDetailsPlaceholder: 'مثال: الرف العلوي، الجهة اليسرى، خلف الصناديق الزرقاء',
    remove: 'إزالة',
    optional: 'اختياري',
    serialNumber: 'الرقم التسلسلي',
    colorLabel: 'اللون',
    lotNumber: 'رقم الدفعة',
    lotExpiry: 'تاريخ انتهاء الدفعة',
    shelf: 'الرف',
    portableStorageLabel: 'وحدة تخزين متنقلة',
    qtyOnHand: 'الكمية المتوفرة',
    assetType: 'نوع الأصل',
    trackedAsset: 'أصل متتبَّع',
    lot: 'مجموعة / طقم',
    flowPending: 'معلّق',
    flowApproved: 'معتمد',
    flowFulfilled: 'منفّذ',
    flowTotal: 'الإجمالي',
    backToCatalog: 'العودة إلى الأصناف',
    location: 'الموقع',
    custodian: 'أمين العهدة',
    category: 'الفئة',
    lastMovement: 'آخر حركة',
    raiseRequest: 'رفع طلب',
    recordMovement: 'تسجيل حركة',
    fullHistory: 'السجل الكامل',
    itemActivity: 'نشاط الصنف',
    noActivity: 'لا يوجد نشاط مسجّل بعد.',
    locationsSub: 'تسلسل الموقع ← المنطقة ← الوحدة عبر جميع المنشآت.',
    items: 'صنف',
    movementsSub: 'استلم الأصناف أو أخرِجها أو انقلها بين المواقع.',
    selectItem: 'الصنف',
    fromShelf: 'من رف',
    toSite: 'إلى موقع',
    toShelf: 'إلى رف',
    transferNote: 'ملاحظة (اختياري)',
    transferNotePlaceholder: 'مثال: النقل إلى منطقة مكيّفة استعدادًا للقمة',
    checkIn: 'استلام',
    checkOut: 'تسليم',
    transfer: 'نقل',
    destination: 'موقع الوجهة',
    issuedTo: 'صُرف إلى',
    movementAuditNote: 'تُسجّل كل حركة في سجل التدقيق غير القابل للتعديل في أودو.',
    recentMovements: 'الحركات الأخيرة',
    noMovements: 'لم تُسجّل أي حركات بعد.',
    requestsSub: 'تتبّع كل طلب من الإنشاء حتى التنفيذ.',
    noRequests: 'لا توجد طلبات بعد.',
    stepRaised: 'مرفوع',
    stepApproved: 'معتمد',
    stepFulfilled: 'منفّذ',
    stepRejected: 'مرفوض',
    approve: 'اعتماد',
    reject: 'رفض',
    fulfil: 'تحديد كمنفّذ',
    auditSub: 'سجل غير قابل للتعديل لمن فعل ماذا ومتى — عبر المحفظة بالكامل.',
    immutable: 'غير قابل للتعديل · مفروض بالخادم',
    colTime: 'الوقت',
    colActor: 'المنفّذ',
    colAction: 'الإجراء',
    colType: 'النوع',
    systemSub: 'إعدادات المستخدمين والأدوار والمنصّة.',
    usersRoles: 'المستخدمون والأدوار',
    systemSettings: 'إعدادات المنصّة',
    addUser: 'إضافة مستخدم',
    fullName: 'الاسم الكامل',
    fullNamePlaceholder: 'مثال: منى السالم',
    mobileLabel: 'رقم الجوال',
    mobilePlaceholder: 'مثال: +966 5X XXX XXXX',
    colMobile: 'الجوال',
    roleLabel: 'الدور',
    createUser: 'إنشاء مستخدم',
    saveChanges: 'حفظ التغييرات',
    edit: 'تعديل',
    delete: 'حذف',
    save: 'حفظ',
    confirmDelete: 'حذف هذا؟ لا يمكن التراجع.',
    deleted: 'تم الحذف',
    updated: 'تم التحديث',
    editUser: 'تعديل',
    userUpdated: 'تم تحديث المستخدم',
    userActivated: 'تم تفعيل المستخدم',
    userDeactivated: 'تم إلغاء تفعيل المستخدم',
    userAdded: 'تمت دعوة المستخدم',
    active: 'نشط',
    inactive: 'غير نشط',
    invited: 'مدعو',
    requestType: 'نوع الطلب',
    reason: 'السبب / ملاحظات',
    reasonPlaceholder: 'أضف سياقًا للمعتمِد…',
    cancel: 'إلغاء',
    submitRequest: 'إرسال الطلب',
    kRequest: 'طلب',
    kApproval: 'اعتماد',
    kMovement: 'حركة',
    kRejection: 'رفض',
    kWriteoff: 'إتلاف',
    typeRetrieve: 'استرجاع',
    typeStore: 'تخزين',
    typeTransfer: 'نقل',
    inboundTitle: 'الوارد / الاستلام',
    inboundSub: 'الأصناف الواردة إلى العهدة لتخزينها.',
    newInbound: 'استلام جديد',
    outboundTitle: 'الصادر / التسليم',
    outboundSub: 'الأصناف المُسترجَعة والمصروفة من المخزن.',
    newOutbound: 'تسليم جديد',
    transfersTitle: 'التحويلات',
    transfersSub: 'الأصناف المنقولة بين المواقع والمناطق والوحدات.',
    newTransfer: 'تحويل جديد',
    destLocation: 'موقع الوجهة',
    issueTo: 'صُرف إلى',
    sourceItem: 'الصنف',
    colProductIn: 'المنتج',
    colTargetLoc: 'التخزين في',
    colIssueFrom: 'من موقع',
    colRoute: 'المسار',
    statTotalInventory: 'إجمالي المخزون',
    statWarehouseInv: 'مخزون المستودع',
    statPortableInv: 'مخزون الوحدات المتنقلة',
    statWarehouses: 'عدد المستودعات',
    statPortableUnits: 'وحدات التخزين المتنقلة',
    statPending: 'طلبات معلّقة',
    inScope: 'ضمن نطاقك',
    fixedStorage: 'تخزين ثابت',
    insideUnits: 'داخل الوحدات',
    sitesNote: 'مستودعات وملحقات',
    rentedNote: 'مستأجرة من ويكيب',
    awaitingAction: 'بانتظار الإجراء',
    pendingRequests: 'طلبات معلّقة',
    awaitingApproval: 'بانتظار اعتمادك',
    readyToFulfil: 'جاهز للتنفيذ',
    chartByCategory: 'المخزون حسب الفئة',
    chartByStatus: 'الطلبات حسب الحالة',
    chartStorageSplit: 'توزيع المخزون',
    writeOff: 'إتلاف',
    writeOffTitle: 'إتلاف مخزون',
    writeOffSub: 'إتلاف نهائي للوحدات. يُسجَّل في سجل التدقيق.',
    writeOffQty: 'الكمية المراد إتلافها',
    confirmWriteOff: 'تأكيد الإتلاف',
    writeOffDone: 'تم إتلاف المخزون',
    reportsTitle: 'التقارير',
    reportsSub: 'استخراج البيانات من أي قسم — مع الفلاتر، بالعربية أو الإنجليزية.',
    dataset: 'مجموعة البيانات',
    dsInventory: 'المخزون',
    dsRequests: 'الطلبات',
    dsAudit: 'سجل التدقيق',
    dsWriteoffs: 'عمليات الإتلاف',
    exportCsv: 'تصدير CSV',
    print: 'طباعة',
    records: 'سجل',
    reportPreview: 'معاينة',
    allTypes: 'كل الأنواع',
    allStatuses: 'كل الحالات',
    allCategories: 'كل الفئات',
    allKinds: 'كل الأنواع',
    noData: 'لا توجد سجلات مطابقة للفلاتر المحددة.',
  },
}

export const ROLES: Record<RoleKey, RoleMeta> = {
  viewer: {
    initials: 'VW', tint: '#F2ECF6', color: '#7A4B9A',
    en: 'Viewer', ar: 'مطّلع',
    userEn: 'Hessa Al-Rashid', userAr: 'حصة الراشد',
    scopeEn: 'View only — no adjust or move', scopeAr: 'اطّلاع فقط دون تعديل أو نقل',
  },
  officer: {
    initials: 'OF', tint: '#E9F6FC', color: '#0C7BA8',
    en: 'Officer', ar: 'أمين',
    userEn: 'Faisal Al-Harbi', userAr: 'فيصل الحربي',
    scopeEn: 'Execute, move & request', scopeAr: 'تنفيذ ونقل وطلب',
  },
  supervisor: {
    initials: 'SV', tint: '#EAF0FB', color: '#3C5FB0',
    en: 'Supervisor', ar: 'مشرف',
    userEn: 'Noura Al-Otaibi', userAr: 'نورة العتيبي',
    scopeEn: 'Place & approve orders', scopeAr: 'إنشاء واعتماد الطلبات',
  },
  admin: {
    initials: 'AD', tint: '#EAF6EF', color: '#0F7A52',
    en: 'Administrator', ar: 'مدير',
    userEn: 'Tariq Al-Dosari', userAr: 'طارق الدوسري',
    scopeEn: 'Users & full oversight', scopeAr: 'المستخدمون والإشراف الكامل',
  },
}

export const STATUS: Record<ItemStatus, { en: string; ar: string; color: string; bg: string; dot: string }> = {
  in_storage: { en: 'In Storage', ar: 'في المخزن', color: '#0F7A52', bg: '#E3F3EB', dot: '#0F7A52' },
  partly_checked_out: { en: 'Partly Checked Out', ar: 'تم تسليم جزء منه', color: '#8A6A0A', bg: '#FAF3DC', dot: '#C29A1F' },
  checked_out: { en: 'Checked Out', ar: 'تم تسليمه', color: '#A9690A', bg: '#FBEFD8', dot: '#A9690A' },
  out_of_stock: { en: 'Out of Stock', ar: 'نفد المخزون', color: '#5b7280', bg: '#EEF3F6', dot: '#93a6b1' },
  in_transit: { en: 'In Transit', ar: 'قيد النقل', color: '#2C6BA8', bg: '#E5EEF7', dot: '#2C6BA8' },
  maintenance: { en: 'Maintenance', ar: 'صيانة', color: '#7A4B9A', bg: '#F1E6F1', dot: '#7A4B9A' },
}

export const REQSTATUS: Record<RequestStatus, { en: string; ar: string; color: string; bg: string }> = {
  pending: { en: 'Pending Approval', ar: 'بانتظار الاعتماد', color: '#A9690A', bg: '#FBEFD8' },
  approved: { en: 'Approved', ar: 'معتمد', color: '#2C6BA8', bg: '#E5EEF7' },
  fulfilled: { en: 'Fulfilled', ar: 'منفّذ', color: '#0F7A52', bg: '#E3F3EB' },
  rejected: { en: 'Rejected', ar: 'مرفوض', color: '#C23B3B', bg: '#F8E5E5' },
}

export const CATCOLOR: Record<string, string> = {
  Regalia: '#B0894A',
  'Gifts of State': '#2C6BA8',
  'Flags & Banners': '#0F7A52',
  Decorations: '#9A4B9A',
  Furnishings: '#A9690A',
  'Vehicles & Fleet': '#3C5FB0',
  Uniforms: '#0C7BA8',
  'Documents & Seals': '#48606E',
  Hospitality: '#C2683A',
  'Food & Beverages': '#1F8A5B',
}

export const CATAR: Record<string, string> = {
  Regalia: 'شعارات ملكية',
  'Gifts of State': 'هدايا رسمية',
  'Flags & Banners': 'أعلام ورايات',
  Decorations: 'أوسمة',
  Furnishings: 'أثاث',
  'Vehicles & Fleet': 'مركبات وأسطول',
  Uniforms: 'أزياء',
  'Documents & Seals': 'وثائق وأختام',
  Hospitality: 'ضيافة',
  'Food & Beverages': 'أطعمة ومشروبات',
}

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const BASE_LOCS: Record<string, LocMeta> = {
  'loc-a01': { siteId: 'riyadh', zone: 'Zone A — Secure Vault', zoneAr: 'المنطقة A — الخزنة الآمنة', unit: 'Shelf A-01', unitAr: 'رف A-01', type: 'temp' },
  'loc-a02': { siteId: 'riyadh', zone: 'Zone A — Secure Vault', zoneAr: 'المنطقة A — الخزنة الآمنة', unit: 'Shelf A-02', unitAr: 'رف A-02', type: 'temp' },
  'loc-av1': { siteId: 'riyadh', zone: 'Zone A — Secure Vault', zoneAr: 'المنطقة A — الخزنة الآمنة', unit: 'Cabinet A-V1', unitAr: 'خزانة A-V1', type: 'temp' },
  'loc-b01': { siteId: 'riyadh', zone: 'Zone B — General Store', zoneAr: 'المنطقة B — المخزن العام', unit: 'Rack B-01', unitAr: 'رف B-01', type: 'dry' },
  'loc-b02': { siteId: 'riyadh', zone: 'Zone B — General Store', zoneAr: 'المنطقة B — المخزن العام', unit: 'Rack B-02', unitAr: 'رف B-02', type: 'dry' },
  'loc-c01': { siteId: 'riyadh', zone: 'Zone C — Oversize Bay', zoneAr: 'المنطقة C — ساحة الأحجام الكبيرة', unit: 'Bay C-01', unitAr: 'ساحة C-01', type: 'dry' },
  'loc-j01': { siteId: 'jeddah', zone: 'Zone J — Staging', zoneAr: 'المنطقة J — التجهيز', unit: 'Shelf J-01', unitAr: 'رف J-01', type: 'dry' },
}

export const BASE_SITES: Site[] = [
  { id: 'riyadh', en: 'Royal Protocol Central Depot — Riyadh', ar: 'المستودع المركزي للبروتوكول — الرياض', metaEn: 'Climate-controlled · CCTV · 3 zones', metaAr: 'مكيّف · مراقبة · 3 مناطق', cityEn: 'Riyadh', cityAr: 'الرياض' },
  { id: 'jeddah', en: 'Jeddah Reception Annex', ar: 'ملحق استقبال جدة', metaEn: 'Staging facility · 1 zone', metaAr: 'منشأة تجهيز · منطقة واحدة', cityEn: 'Jeddah', cityAr: 'جدة' },
]

// Portable storage units rented from WheeKeep by this customer.
export const PORTABLE: Record<string, PortableUnit> = {
  'ps-014': { tag: 'WK-PS-014', nameEn: 'Climate-Controlled Portable Vault', nameAr: 'خزنة محمولة بتحكم مناخي', sizeEn: 'Large · 2.4m', sizeAr: 'كبير · 2.4م', type: 'temp', cityEn: 'Riyadh', cityAr: 'الرياض', rentedEn: 'Rented since Mar 2026', rentedAr: 'مستأجرة منذ مارس 2026' },
  'ps-021': { tag: 'WK-PS-021', nameEn: 'Flight Case Set', nameAr: 'طقم حقائب شحن', sizeEn: 'Medium · set of 3', sizeAr: 'متوسط · طقم من 3', type: 'dry', cityEn: 'Jeddah', cityAr: 'جدة', rentedEn: 'Rented since Apr 2026', rentedAr: 'مستأجرة منذ أبريل 2026' },
  'ps-033': { tag: 'WK-PS-033', nameEn: 'Mobile Secure Safe', nameAr: 'خزنة آمنة محمولة', sizeEn: 'Small · high-security', sizeAr: 'صغير · أمن عالٍ', type: 'temp', cityEn: 'Riyadh', cityAr: 'الرياض', rentedEn: 'Rented since May 2026', rentedAr: 'مستأجرة منذ مايو 2026' },
}

// ---- seed records ----------------------------------------------------------
export const SEED_ITEMS: Item[] = [
  { id: 'RP-1042', qty: 1, lot: false, nameEn: 'Ceremonial Sword of State', nameAr: 'سيف الدولة الاحتفالي', cat: 'Regalia', status: 'in_storage', loc: 'loc-av1', custEn: 'Vault Custody', custAr: 'عهدة الخزنة', descEn: 'Gold-hilted ceremonial sword used in state investiture ceremonies. Stored under high-security protocol.', descAr: 'سيف احتفالي بمقبض ذهبي يُستخدم في مراسم التنصيب الرسمية. يُحفظ بموجب بروتوكول أمني مشدّد.', last: '12 Jun 2026' },
  { id: 'RP-1043', qty: 1, lot: false, nameEn: 'State Gift: Gold Falcon', nameAr: 'هدية رسمية: صقر ذهبي', cat: 'Gifts of State', status: 'in_storage', loc: 'loc-av1', custEn: 'Vault Custody', custAr: 'عهدة الخزنة', descEn: 'Gilded falcon sculpture received as a state gift. Catalogued for protocol display and gifting records.', descAr: 'منحوتة صقر مذهّبة استُلمت كهدية رسمية. مُفهرسة لسجلات العرض والإهداء.', last: '09 Jun 2026' },
  { id: 'RP-1044', qty: 1, lot: false, nameEn: 'Royal Standard Flag (Large)', nameAr: 'العلم الملكي (كبير)', cat: 'Flags & Banners', status: 'checked_out', loc: 'ps-021', custEn: 'Jeddah Annex', custAr: 'ملحق جدة', descEn: 'Large royal standard used at official receptions. Currently issued to the Jeddah reception detail.', descAr: 'علم ملكي كبير يُستخدم في الاستقبالات الرسمية. مصروف حاليًا لفريق استقبال جدة.', last: '14 Jun 2026' },
  { id: 'RP-1045', qty: 24, lot: true, nameEn: 'Commemorative Medal Set', nameAr: 'طقم أوسمة تذكارية', cat: 'Decorations', status: 'in_storage', loc: 'loc-a01', custEn: 'Vault Custody', custAr: 'عهدة الخزنة', descEn: 'Boxed set of commemorative medals awarded at national ceremonies.', descAr: 'طقم أوسمة تذكارية معلّبة تُمنح في المناسبات الوطنية.', last: '02 Jun 2026' },
  { id: 'RP-1046', qty: 1, lot: false, nameEn: 'Ceremonial Carpet (6×4m)', nameAr: 'سجادة احتفالية (6×4م)', cat: 'Furnishings', status: 'in_transit', loc: 'loc-c01', custEn: 'In Transit', custAr: 'قيد النقل', descEn: 'Hand-woven ceremonial carpet for red-carpet arrivals. Being transferred to the Jeddah annex.', descAr: 'سجادة احتفالية منسوجة يدويًا لمراسم الاستقبال. قيد النقل إلى ملحق جدة.', last: '15 Jun 2026' },
  { id: 'RP-1047', qty: 16, lot: true, nameEn: 'State Vehicle Pennant Set', nameAr: 'طقم رايات المركبات', cat: 'Vehicles & Fleet', status: 'in_storage', loc: 'loc-b01', custEn: 'General Store', custAr: 'المخزن العام', descEn: 'Set of vehicle pennants mounted on the official motorcade fleet for state visits.', descAr: 'طقم رايات تُثبّت على أسطول الموكب الرسمي للزيارات الرسمية.', last: '28 May 2026' },
  { id: 'RP-1048', qty: 1, lot: false, nameEn: 'Diplomatic Gift: Crystal Vase', nameAr: 'هدية دبلوماسية: مزهرية كريستال', cat: 'Gifts of State', status: 'in_storage', loc: 'ps-014', custEn: 'Vault Custody', custAr: 'عهدة الخزنة', descEn: 'Crystal vase received from a visiting delegation. Logged in the gifts-of-state register.', descAr: 'مزهرية كريستال استُلمت من وفد زائر. مُسجّلة في سجل الهدايا الرسمية.', last: '30 May 2026' },
  { id: 'RP-1049', qty: 1, lot: false, nameEn: 'Honor Guard Uniform', nameAr: 'زي الحرس الاحتفالي', cat: 'Uniforms', status: 'in_storage', loc: 'loc-b02', custEn: 'General Store', custAr: 'المخزن العام', descEn: 'Ceremonial honor-guard uniform, dry-cleaned and ready for the next state ceremony.', descAr: 'زي الحرس الاحتفالي، منظّف وجاهز للمناسبة الرسمية القادمة.', last: '10 Jun 2026' },
  { id: 'RP-1050', qty: 1, lot: false, nameEn: 'Royal Seal Stamp (Historic)', nameAr: 'ختم السجل الملكي (تاريخي)', cat: 'Documents & Seals', status: 'in_storage', loc: 'ps-033', custEn: 'Vault Custody', custAr: 'عهدة الخزنة', descEn: 'Historic royal seal held under maximum-security custody. Access requires dual authorisation.', descAr: 'ختم ملكي تاريخي محفوظ بعهدة أمنية قصوى. يتطلب الوصول تفويضًا مزدوجًا.', last: '01 Jun 2026' },
  { id: 'RP-1051', qty: 8, lot: true, nameEn: 'Bilingual Welcome Banner Set', nameAr: 'طقم لافتات ترحيب ثنائية اللغة', cat: 'Flags & Banners', status: 'in_storage', loc: 'ps-021', custEn: 'General Store', custAr: 'المخزن العام', descEn: 'Arabic/English welcome banners for airport and palace arrivals.', descAr: 'لافتات ترحيب بالعربية والإنجليزية لاستقبالات المطار والقصر.', last: '20 May 2026' },
  { id: 'RP-1052', qty: 12, lot: true, nameEn: 'Gilded Reception Chairs (×12)', nameAr: 'كراسي استقبال مذهّبة (×12)', cat: 'Furnishings', status: 'in_storage', loc: 'loc-c01', custEn: 'Oversize Bay', custAr: 'ساحة الأحجام الكبيرة', descEn: 'Set of twelve gilded reception chairs for formal majlis seating.', descAr: 'طقم من اثني عشر كرسي استقبال مذهّب لجلوس المجلس الرسمي.', last: '18 May 2026' },
  { id: 'RP-1053', qty: 120, lot: true, nameEn: 'State Banquet Cutlery Set', nameAr: 'طقم أدوات مأدبة الدولة', cat: 'Hospitality', status: 'in_transit', loc: 'loc-c01', custEn: 'In Transit', custAr: 'قيد النقل', descEn: 'Silver-service cutlery set for state banquets. In transit to the Jeddah annex.', descAr: 'طقم أدوات مائدة فضي للمآدب الرسمية. قيد النقل إلى ملحق جدة.', last: '15 Jun 2026' },
  { id: 'RP-1054', qty: 60, lot: true, nameEn: 'Arabic Coffee & Dates Hampers', nameAr: 'سلال القهوة العربية والتمر', cat: 'Food & Beverages', status: 'in_storage', loc: 'loc-b01', custEn: 'General Store', custAr: 'المخزن العام', descEn: 'Welcome hampers of Arabic coffee and premium dates served to arriving delegations.', descAr: 'سلال ترحيبية من القهوة العربية والتمر الفاخرة تُقدَّم للوفود الوافدة.', batches: [{ code: 'LOT-0612', qty: 40, expiry: '2026-09-30', received: '16 Jun 2026' }, { code: 'LOT-0520', qty: 20, expiry: '2026-08-15', received: '20 May 2026' }], last: '16 Jun 2026' },
]

export const SEED_REQUESTS: PortalRequest[] = [
  { id: 'REQ-1042', type: 'retrieve', itemId: 'RP-1045', qty: 6, fromLoc: 'loc-a01', role: 'officer', status: 'pending', createdAt: '15 Jun 2026, 09:14' },
  { id: 'REQ-1041', type: 'transfer', itemId: 'RP-1046', qty: 1, fromLoc: 'loc-c01', toLoc: 'loc-j01', role: 'officer', status: 'approved', createdAt: '14 Jun 2026, 16:40' },
  { id: 'REQ-1040', type: 'store', itemId: null, qty: 2, toLoc: 'loc-av1', newProduct: { nameEn: 'Engraved Welcome Shield', nameAr: 'درع ترحيب منقوش', cat: 'Gifts of State' }, role: 'officer', status: 'pending', createdAt: '15 Jun 2026, 08:05' },
  { id: 'REQ-1039', type: 'store', itemId: 'RP-1049', qty: 1, toLoc: 'loc-b02', role: 'officer', status: 'fulfilled', createdAt: '10 Jun 2026, 11:02' },
  { id: 'REQ-1038', type: 'retrieve', itemId: 'RP-1048', qty: 1, fromLoc: 'loc-av1', role: 'officer', status: 'rejected', createdAt: '08 Jun 2026, 13:25' },
  { id: 'REQ-1037', type: 'retrieve', itemId: 'RP-1044', qty: 1, fromLoc: 'loc-j01', role: 'officer', status: 'fulfilled', createdAt: '14 Jun 2026, 08:20' },
  { id: 'REQ-1036', type: 'transfer', itemId: 'RP-1053', qty: 40, fromLoc: 'loc-c01', toLoc: 'loc-j01', role: 'officer', status: 'pending', createdAt: '15 Jun 2026, 10:30' },
  { id: 'REQ-1035', type: 'store', itemId: null, qty: 1, toLoc: 'loc-av1', newProduct: { nameEn: 'Royal Seal Stamp (Historic)', nameAr: 'ختم السجل الملكي (تاريخي)', cat: 'Documents & Seals' }, role: 'officer', status: 'fulfilled', createdAt: '01 Jun 2026, 09:00' },
]

export const SEED_AUDIT: AuditEntry[] = [
  { id: 1, time: '15 Jun, 16:42', actor: 'Saud Al-Qahtani', role: 'officer', kind: 'movement', en: 'Transfer started · Ceremonial Carpet (6×4m) → Jeddah', ar: 'بدء النقل · سجادة احتفالية (6×4م) ← جدة', itemId: 'RP-1046' },
  { id: 2, time: '15 Jun, 09:14', actor: 'Faisal Al-Harbi', role: 'officer', kind: 'request', en: 'Request raised · Retrieve Commemorative Medal Set', ar: 'رفع طلب · استرجاع طقم أوسمة تذكارية', itemId: 'RP-1045' },
  { id: 3, time: '14 Jun, 16:41', actor: 'Noura Al-Otaibi', role: 'supervisor', kind: 'approval', en: 'Request REQ-1041 approved · Transfer Ceremonial Carpet', ar: 'اعتماد الطلب REQ-1041 · نقل سجادة احتفالية', itemId: 'RP-1046' },
  { id: 4, time: '14 Jun, 08:30', actor: 'Saud Al-Qahtani', role: 'officer', kind: 'movement', en: 'Checked out · Royal Standard Flag (Large) → Jeddah Annex', ar: 'تسليم · العلم الملكي (كبير) ← ملحق جدة', itemId: 'RP-1044' },
  { id: 5, time: '10 Jun, 11:05', actor: 'Saud Al-Qahtani', role: 'officer', kind: 'movement', en: 'Checked in · Honor Guard Uniform → General Store B-02', ar: 'استلام · زي الحرس الاحتفالي ← المخزن العام B-02', itemId: 'RP-1049' },
  { id: 6, time: '10 Jun, 11:02', actor: 'Noura Al-Otaibi', role: 'supervisor', kind: 'approval', en: 'Request REQ-1039 approved · Store Honor Guard Uniform', ar: 'اعتماد الطلب REQ-1039 · تخزين زي الحرس', itemId: 'RP-1049' },
  { id: 7, time: '08 Jun, 13:25', actor: 'Noura Al-Otaibi', role: 'supervisor', kind: 'rejection', en: 'Request REQ-1038 rejected · item reserved for state visit', ar: 'رفض الطلب REQ-1038 · الصنف محجوز لزيارة رسمية', itemId: 'RP-1048' },
]

export const SEED_NOTIFS: Notif[] = [
  { id: 1, textEn: 'Your request REQ-1039 was fulfilled', textAr: 'تم تنفيذ طلبك REQ-1039', time: '10 Jun, 11:05', read: true, kind: 'fulfilled', role: 'officer' },
  { id: 2, textEn: 'Request REQ-1038 was rejected', textAr: 'تم رفض الطلب REQ-1038', time: '08 Jun, 13:25', read: true, kind: 'rejected', role: 'officer' },
]

export const SEED_USERS: PortalUser[] = [
  { id: 'u-viewer', nameEn: 'Hessa Al-Rashid', nameAr: 'حصة الراشد', email: 'hessa.al-rashid@rp.gov.sa', role: 'viewer', status: 'active', initials: 'VW' },
  { id: 'u-officer', nameEn: 'Faisal Al-Harbi', nameAr: 'فيصل الحربي', email: 'faisal.al-harbi@rp.gov.sa', role: 'officer', status: 'active', initials: 'OF' },
  { id: 'u-supervisor', nameEn: 'Noura Al-Otaibi', nameAr: 'نورة العتيبي', email: 'noura.al-otaibi@rp.gov.sa', role: 'supervisor', status: 'active', initials: 'SV' },
  { id: 'u-admin', nameEn: 'Tariq Al-Dosari', nameAr: 'طارق الدوسري', email: 'tariq.al-dosari@rp.gov.sa', role: 'admin', status: 'active', initials: 'AD' },
  { id: 'u-officer2', nameEn: 'Saud Al-Qahtani', nameAr: 'سعود القحطاني', email: 'saud.al-qahtani@rp.gov.sa', role: 'officer', status: 'active', initials: 'OF' },
]
