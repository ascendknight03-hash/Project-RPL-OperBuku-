import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowDownUp, ArrowRight, Bell, BookOpen, Check, ChevronDown, CircleHelp, Edit3, Filter, Flag,
  Heart, ImagePlus, LayoutDashboard, Leaf, Lock, LogIn, LogOut, MapPin, Menu, MessageCircle, Plus,
  Search, ShieldAlert, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, User, Users, X
} from "lucide-react";
import {
  createListing,
  deleteListing,
  fetchAdminReports,
  fetchAdminUsers,
  fetchListings,
  fetchMyListings,
  fetchNotifications,
  fetchSavedIds,
  fetchSession,
  loginAccount,
  logoutAccount,
  markNotificationsRead,
  registerAccount,
  resolveAdminReport,
  submitReport,
  toggleCommunityBadge,
  toggleSavedListing,
  toggleUserBlock,
  updateListing,
  updateListingStatus,
  updateProfile,
  uploadPhoto,
  type AdminReport,
  type AppNotification,
  type UserProfile
} from "./api";
import {
  SEMESTERS,
  filterListings,
  normalizeListingPrice,
  normalizeWhatsapp,
  type Availability,
  type Distribution,
  type Listing
} from "./catalog";
import { loadSavedIds, saveSavedIds } from "./listingStorage";

const modes: Array<{ Name: "Semua" | Distribution; Color: string }> = [
  { Name: "Semua", Color: "all" }, { Name: "Hibah", Color: "give" },
  { Name: "Barter", Color: "swap" }, { Name: "Beli murah", Color: "buy" }
];
const faculties = ["Semua jurusan", "Informatika", "Matematika", "Kimia", "Fisika", "Ekonomi dan Bisnis"];
const campuses = ["Semua kampus", "ITB · Ganesha", "Universitas Padjadjaran"];
const formatPrice = (price: number) => price === 0 ? "Gratis" : `Rp${price.toLocaleString("id-ID")}`;

type PendingAction =
  | { type: "openListingModal" }
  | { type: "openDashboard" }
  | { type: "contactListing"; listingId: number }
  | null;

function readGuestSavedIds(): number[] {
  try {
    return loadSavedIds(window.localStorage);
  } catch {
    return [];
  }
}

function App() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [mode, setMode] = useState("Semua");
  const [search, setSearch] = useState("");
  const [faculty, setFaculty] = useState("Semua jurusan");
  const [campus, setCampus] = useState("Semua kampus");
  const [semester, setSemester] = useState("Semua semester");
  const [sort, setSort] = useState("Terbaru");
  const [liked, setLiked] = useState<number[]>(readGuestSavedIds);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [showListing, setShowListing] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [showDashboard, setShowDashboard] = useState(false);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminReports, setAdminReports] = useState<AdminReport[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [toast, setToast] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => filterListings(listings, {
    search,
    mode,
    faculty,
    campus,
    semester,
    sort,
    savedIds: showSavedOnly ? liked : undefined
  }), [listings, mode, search, faculty, campus, semester, sort, showSavedOnly, liked]);

  async function syncCatalogAndSession() {
    setLoadingCatalog(true);
    try {
      const [user, catalog] = await Promise.all([fetchSession(), fetchListings()]);
      setCurrentUser(user);
      setListings(catalog);
      if (user) {
        const [saved, notifs] = await Promise.all([fetchSavedIds(), fetchNotifications()]);
        setLiked(saved);
        setNotifications(notifs);
      } else {
        setLiked(readGuestSavedIds());
        setNotifications([]);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Gagal memuat data dari server lokal.";
      flash(msg);
    } finally {
      setLoadingCatalog(false);
    }
  }

  useEffect(() => {
    syncCatalogAndSession();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        searchInputRef.current?.focus();
      } else if (event.key === "Escape") {
        setSelected(null);
        setShowListing(false);
        setEditingListing(null);
        setShowDashboard(false);
        setShowNotifications(false);
        setShowAdminPanel(false);
        setShowAuthModal(false);
        setShowProfileModal(false);
        setMobileNavOpen(false);
        setUserMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3500);
  }

  async function toggleLike(id: number) {
    if (currentUser) {
      try {
        const nextIds = await toggleSavedListing(id);
        setLiked(nextIds);
      } catch (error) {
        flash(error instanceof Error ? error.message : "Gagal memperbarui simpanan.");
      }
      return;
    }

    setLiked((current) => {
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id];
      try {
        saveSavedIds(next, window.localStorage);
      } catch (error) {
        console.error("Gagal menyimpan daftar favorit.", error);
      }
      return next;
    });
  }

  function openCatalogView(savedOnly: boolean) {
    setShowSavedOnly(savedOnly);
    setMobileNavOpen(false);
    document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" });
  }

  async function openDashboardPanel() {
    setShowDashboard(true);
    setLoadingDashboard(true);
    try {
      const items = await fetchMyListings();
      setMyListings(items);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal memuat daftar buku milikmu.");
    } finally {
      setLoadingDashboard(false);
    }
  }

  async function openNotificationsPanel() {
    setShowNotifications(true);
    setUserMenuOpen(false);
    setMobileNavOpen(false);
    try {
      const notifs = await fetchNotifications();
      setNotifications(notifs);
      if (notifs.some((item) => !item.IsRead)) {
        await markNotificationsRead();
        setNotifications((current) => current.map((item) => ({ ...item, IsRead: true })));
      }
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal memuat notifikasi.");
    }
  }

  async function openAdminModal() {
    setShowAdminPanel(true);
    setUserMenuOpen(false);
    setMobileNavOpen(false);
    setLoadingAdmin(true);
    try {
      const [reports, users] = await Promise.all([fetchAdminReports(), fetchAdminUsers()]);
      setAdminReports(reports);
      setAdminUsers(users);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal memuat panel admin.");
    } finally {
      setLoadingAdmin(false);
    }
  }

  async function handleAdminResolve(reportId: number, action: "takedown" | "block_owner" | "dismiss", adminNote: string) {
    try {
      await resolveAdminReport(reportId, action, adminNote);
      const [reports, users, catalog] = await Promise.all([fetchAdminReports(), fetchAdminUsers(), fetchListings()]);
      setAdminReports(reports);
      setAdminUsers(users);
      setListings(catalog);
      flash(action === "dismiss" ? "Laporan ditandai selesai tanpa tindakan." : "Tindakan moderasi dijalankan dan pemilik diberi notifikasi.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal memproses laporan.");
    }
  }

  async function handleToggleCommunity(userId: number, nextState: boolean) {
    try {
      const updated = await toggleCommunityBadge(userId, nextState);
      setAdminUsers((current) => current.map((u) => u.Id === userId ? updated : u));
      const catalog = await fetchListings();
      setListings(catalog);
      flash(nextState ? `Badge Komunitas diberikan kepada ${updated.Name || updated.Email}.` : "Badge Komunitas dicabut.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal mengubah badge Komunitas.");
    }
  }

  async function handleToggleBlockUser(userId: number, nextState: boolean) {
    try {
      const updated = await toggleUserBlock(userId, nextState);
      setAdminUsers((current) => current.map((u) => u.Id === userId ? updated : u));
      flash(nextState ? `Akun ${updated.Email} diblokir.` : `Pemblokiran akun ${updated.Email} dibuka.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal mengubah status blokir akun.");
    }
  }

  function executePendingOrContinue(action: PendingAction, latestListings: Listing[] = listings) {
    if (!action) return;
    if (action.type === "openListingModal") {
      setEditingListing(null);
      setShowListing(true);
    } else if (action.type === "openDashboard") {
      openDashboardPanel();
    } else if (action.type === "contactListing") {
      const match = latestListings.find((item) => item.Id === action.listingId) || null;
      if (match) setSelected(match);
    }
    setPendingAction(null);
  }

  function requireAuthenticatedProfile(action: PendingAction) {
    setMobileNavOpen(false);
    setUserMenuOpen(false);
    if (!currentUser) {
      setPendingAction(action);
      setSelected(null);
      setShowAuthModal(true);
      return;
    }
    if (!currentUser.ProfileCompleted) {
      setPendingAction(action);
      setSelected(null);
      setShowProfileModal(true);
      return;
    }
    executePendingOrContinue(action);
  }

  async function handleAuthSuccess(user: UserProfile) {
    setCurrentUser(user);
    setShowAuthModal(false);
    const [catalog, saved, notifs] = await Promise.all([fetchListings(), fetchSavedIds(), fetchNotifications()]);
    setListings(catalog);
    setLiked(saved);
    setNotifications(notifs);
    if (selected) {
      const refreshedSelected = catalog.find((item) => item.Id === selected.Id) || null;
      setSelected(refreshedSelected);
    }

    if (!user.ProfileCompleted) {
      setShowProfileModal(true);
      flash("Akun berhasil masuk. Lengkapi profil singkatmu sekali ini.");
      return;
    }

    flash(`Selamat datang, ${user.Name || user.Email}!`);
    executePendingOrContinue(pendingAction, catalog);
  }

  async function handleProfileSaved(user: UserProfile) {
    setCurrentUser(user);
    setShowProfileModal(false);
    flash("Profil mahasiswa berhasil disimpan.");
    executePendingOrContinue(pendingAction);
  }

  async function handleLogout() {
    try {
      await logoutAccount();
      setCurrentUser(null);
      setUserMenuOpen(false);
      setShowDashboard(false);
      setShowNotifications(false);
      setShowAdminPanel(false);
      setNotifications([]);
      setMyListings([]);
      setEditingListing(null);
      setPendingAction(null);
      setLiked(readGuestSavedIds());
      const catalog = await fetchListings();
      setListings(catalog);
      if (selected) {
        setSelected(catalog.find((item) => item.Id === selected.Id) || null);
      }
      flash("Kamu telah keluar dari akun.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal keluar.");
    }
  }

  async function handleStatusChange(listingId: number, nextStatus: Exclude<Availability, "Dicabut">) {
    try {
      const updated = await updateListingStatus(listingId, nextStatus);
      setListings((current) => current.map((item) => item.Id === listingId ? updated : item));
      setMyListings((current) => current.map((item) => item.Id === listingId ? updated : item));
      if (selected?.Id === listingId) {
        setSelected(updated);
      }
      flash(`Status "${updated.Title}" diubah menjadi ${nextStatus}.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal mengubah status buku.");
    }
  }

  async function handleWithdrawListing(listingId: number) {
    try {
      await deleteListing(listingId);
      setListings((current) => current.filter((item) => item.Id !== listingId));
      setMyListings((current) => current.filter((item) => item.Id !== listingId));
      if (selected?.Id === listingId) {
        setSelected(null);
      }
      flash("Listing berhasil dicabut dari katalog.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gagal mencabut listing.");
    }
  }

  async function submitListing(event: FormEvent<HTMLFormElement>, uploadedImage: string): Promise<string | null> {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const distribution = form.get("Distribution") as Distribution;
    let normalizedPrice = 0;
    let normalizedWhatsapp = "";
    try {
      normalizedPrice = normalizeListingPrice(distribution, Number(form.get("Price") || 0));
      normalizedWhatsapp = normalizeWhatsapp(String(form.get("Whatsapp") || ""));
    } catch (error) {
      return error instanceof Error ? error.message : "Data formulir belum valid.";
    }

    const payload = {
      Title: String(form.get("Title")).trim(),
      Author: String(form.get("Author")).trim(),
      Course: String(form.get("Course")).trim(),
      CourseCode: String(form.get("CourseCode")).trim().toUpperCase(),
      Faculty: String(form.get("Faculty")),
      Campus: String(form.get("Campus")),
      Semester: String(form.get("Semester")),
      Distribution: distribution,
      Price: normalizedPrice,
      Condition: Number(form.get("Condition")),
      ConditionNote: String(form.get("ConditionNote")).trim(),
      MeetingPoint: String(form.get("MeetingPoint")).trim(),
      Owner: String(form.get("Owner")).trim(),
      Whatsapp: normalizedWhatsapp,
      Image: uploadedImage || undefined
    };

    try {
      if (editingListing) {
        const updated = await updateListing(editingListing.Id, payload);
        setListings((current) => current.map((item) => item.Id === updated.Id ? updated : item));
        setMyListings((current) => current.map((item) => item.Id === updated.Id ? updated : item));
        if (selected?.Id === updated.Id) {
          setSelected(updated);
        }
        setEditingListing(null);
        setShowListing(false);
        flash("Perubahan listing berhasil disimpan.");
      } else {
        const created = await createListing(payload);
        setListings((current) => [created, ...current]);
        setMyListings((current) => [created, ...current]);
        setShowListing(false);
        setShowSavedOnly(false);
        setMode("Semua"); setSearch(""); setFaculty("Semua jurusan"); setCampus("Semua kampus");
        setSemester("Semua semester");
        flash("Bahan ajar berhasil diterbitkan ke katalog.");
      }
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Gagal menyimpan bahan ajar.";
    }
  }

  const waMessage = (item: Listing) => encodeURIComponent(
    `Halo ${item.Owner}, saya tertarik dengan "${item.Title}" (${item.CourseCode}) di OperBuku. Apakah masih tersedia?`
  );

  const userInitial = currentUser
    ? (currentUser.Name || currentUser.Email).charAt(0).toUpperCase()
    : "";

  const userBadgeLabel = currentUser?.Role === "admin"
    ? "Admin"
    : currentUser?.IsCommunity
      ? "Komunitas"
      : "Mahasiswa";
  const unreadNotifCount = notifications.filter((item) => !item.IsRead).length;

  return <div className="app-frame">
    <div className="announcement"><Leaf size={14} /><span>Bahan ajar berputar, manfaat berlanjut.</span>
      <span className="announcement-separator">·</span><span>Mulai dari kampusmu</span></div>
    <header className="site-header">
      <a className="wordmark" href="#home" aria-label="OperBuku beranda"><span className="wordmark-icon"><BookOpen size={19} /></span>
        <span>oper<span>buku</span></span><i>.</i></a>
      <nav className="primary-nav">
        <a className={!showSavedOnly ? "nav-active" : ""} href="#katalog" onClick={() => setShowSavedOnly(false)}>Jelajahi</a>
        <a href="#cara-kerja" onClick={() => setShowSavedOnly(false)}>Cara kerja</a>
        <button className={`nav-link ${showSavedOnly ? "nav-active" : ""}`} onClick={() => openCatalogView(!showSavedOnly)}>
          Simpanan{liked.length > 0 && <span className="saved-count">{liked.length}</span>}</button>
        {currentUser && <button className="nav-link" onClick={() => requireAuthenticatedProfile({ type: "openDashboard" })}>
          Dashboard</button>}
        {currentUser?.Role === "admin" && <button className="nav-link" onClick={openAdminModal}>
          Admin</button>}</nav>
      <div className="header-actions">
        <button className="sell-button" onClick={() => requireAuthenticatedProfile({ type: "openListingModal" })}><Plus size={16} />Titipkan buku</button>
        {currentUser && <button className="notif-button" onClick={openNotificationsPanel} aria-label="Notifikasi">
          <Bell size={16} />{unreadNotifCount > 0 && <span className="saved-count">{unreadNotifCount}</span>}
        </button>}
        <button className="mobile-menu" onClick={() => setMobileNavOpen(!mobileNavOpen)} aria-label="Buka menu navigasi" aria-expanded={mobileNavOpen}>
          {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}</button>
        {currentUser ? <div className="account-menu-wrap">
          <button className="account-chip" onClick={() => setUserMenuOpen(!userMenuOpen)} aria-expanded={userMenuOpen}>
            <span className="user-avatar">{userInitial}</span>
            <span className="account-chip-meta">
              <strong>{currentUser.Name || currentUser.Email.split("@")[0]}</strong>
              <small>{userBadgeLabel}</small>
            </span>
            <ChevronDown size={13} />
          </button>
          {userMenuOpen && <div className="account-dropdown" role="menu">
            <div className="account-dropdown-head">
              <strong>{currentUser.Name || "Profil belum lengkap"}</strong>
              <span>{currentUser.Email}</span>
            </div>
            <button onClick={() => requireAuthenticatedProfile({ type: "openDashboard" })}>
              <LayoutDashboard size={14} />Dashboard bukuku
            </button>
            <button onClick={openNotificationsPanel}>
              <Bell size={14} />Notifikasi {unreadNotifCount > 0 ? `(${unreadNotifCount})` : ""}
            </button>
            {currentUser.Role === "admin" && <button onClick={openAdminModal}>
              <ShieldAlert size={14} />Panel Moderasi Admin
            </button>}
            <button onClick={() => { setUserMenuOpen(false); setShowProfileModal(true); }}>
              <User size={14} />{currentUser.ProfileCompleted ? "Edit profil mahasiswa" : "Lengkapi profil"}
            </button>
            <button className="danger-action" onClick={handleLogout}><LogOut size={14} />Keluar</button>
          </div>}
        </div> : <button className="auth-button" onClick={() => { setPendingAction(null); setShowAuthModal(true); }}>
          <LogIn size={14} />Masuk</button>}
      </div>
    </header>
    {mobileNavOpen && <nav className="mobile-nav-drawer" aria-label="Menu navigasi mobile">
      <button onClick={() => openCatalogView(false)}>Jelajahi katalog</button>
      <a href="#cara-kerja" onClick={() => setMobileNavOpen(false)}>Cara kerja</a>
      <button onClick={() => openCatalogView(true)}>Simpanan ({liked.length})</button>
      {currentUser ? <>
        <button onClick={() => requireAuthenticatedProfile({ type: "openDashboard" })}>Dashboard bukuku</button>
        <button onClick={openNotificationsPanel}>Notifikasi ({unreadNotifCount})</button>
        {currentUser.Role === "admin" && <button onClick={openAdminModal}>Panel Admin</button>}
        <button onClick={() => { setMobileNavOpen(false); setShowProfileModal(true); }}>
          Profil ({currentUser.Name || currentUser.Email})
        </button>
        <button onClick={() => { setMobileNavOpen(false); handleLogout(); }}>Keluar</button>
      </> : <button onClick={() => { setMobileNavOpen(false); setShowAuthModal(true); }}>Masuk / Daftar</button>}
      <button className="mobile-nav-cta" onClick={() => requireAuthenticatedProfile({ type: "openListingModal" })}><Plus size={14} />Titipkan buku</button>
    </nav>}

    <main id="home">
      <section className="intro-band">
        <div className="intro-copy"><div className="intro-kicker"><span /> RUANG BERTUKAR BAHAN AJAR KAMPUS</div>
          <h1>Ilmu jangan<br /><em>berhenti di rak.</em></h1>
          <p>Buku, diktat, dan modul dari kakak tingkatmu. Temukan yang kamu butuhkan, teruskan yang sudah selesai.</p>
          <a href="#katalog" className="intro-link">Jelajahi bahan ajar <ArrowRight size={16} /></a>
          <div className="community-note"><span className="avatar-stack"><i>R</i><i>A</i><i>D</i><i>+</i></span>
            <span>Berbagi ilmu, mulai dari teman kampus</span></div>
        </div>
        <div className="intro-art" aria-label="Tumpukan buku bekas yang siap digunakan kembali">
          <div className="art-sticker sticker-top"><Leaf size={13} /> PUTAR LAGI</div>
          <div className="book-stack"><div className="book book-one"><span>CATATAN<br />PERKULIAHAN</span><i>02</i></div>
            <div className="book book-two"><span>IDE YANG<br />TERUS TUMBUH</span><i>01</i></div>
            <div className="book book-three"><BookOpen size={21} /><span>RUANG KECIL<br />UNTUK ILMU</span></div>
            <span className="book-leaf leaf-one" /><span className="book-leaf leaf-two" /></div>
          <div className="art-caption"><span>01 / SIKLUS BARU</span><span>SETIAP BUKU PUNYA CERITA LANJUTAN</span></div>
        </div>
        <div className="intro-index">OB—01</div>
      </section>

      <section className="impact-strip" id="cara-kerja"><div><span className="impact-icon"><ArrowDownUp size={17} /></span>
        <span><strong>Hibah, barter, atau beli</strong><small>Pilih cara yang paling pas</small></span></div>
        <span className="impact-divider" /><div><span className="impact-icon"><MapPin size={17} /></span>
        <span><strong>Ketemu di kampus</strong><small>Tanpa ongkir, tanpa ribet</small></span></div>
        <span className="impact-divider" /><div><span className="impact-icon"><Leaf size={17} /></span>
        <span><strong>Pakai lebih lama</strong><small>Kurangi tumpukan dan limbah</small></span></div>
        <a className="impact-about" href="#katalog">Lihat katalog <ArrowRight size={15} /></a>
      </section>

      <section className="catalog-section" id="katalog">
        <div className="catalog-title-row"><div><div className="section-eyebrow"><Sparkles size={13} /> DARI KAMPUS, UNTUK KAMPUS</div>
            <h2>Temukan bahan ajarmu<span>.</span></h2><p>Barang nyata dari mahasiswa. Kondisi dijelaskan apa adanya.</p></div>
          <div className="catalog-total"><strong>{filtered.length.toString().padStart(2, "0")}</strong><span>BAHAN AJAR<br />TERSEDIA</span></div></div>
        <div className={`catalog-tools ${mobileFilters ? "mobile-open" : ""}`}>
          <label className="search-field"><Search size={17} /><input ref={searchInputRef} value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari judul, mata kuliah, atau kode..." /><kbd onClick={() => searchInputRef.current?.focus()} title="Tekan Ctrl+K atau Cmd+K untuk mencari">⌘ K</kbd></label>
          <span className="tool-divider" />
          <label className="select-field"><span>KAMPUS</span><select value={campus} onChange={(event) => setCampus(event.target.value)}>
            {campuses.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label>
          <label className="select-field"><span>JURUSAN</span><select value={faculty} onChange={(event) => setFaculty(event.target.value)}>
            {faculties.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label>
          <label className="select-field semester-select"><span>SEMESTER</span><select value={semester} onChange={(event) => setSemester(event.target.value)}>
            {["Semua semester", ...SEMESTERS].map((item) => <option key={item}>{item}</option>)}
          </select><ChevronDown size={14} /></label>
          <button className="filter-button" onClick={() => setMobileFilters(!mobileFilters)} title="Tampilkan filter" aria-expanded={mobileFilters}>
            <SlidersHorizontal size={16} /><Filter size={12} /></button>
        </div>
        <div className="catalog-subnav"><div className="mode-tabs" role="tablist" aria-label="Filter skema perolehan">
          {modes.map((item) => <button key={item.Name} role="tab" aria-selected={mode === item.Name}
            className={`mode-tab ${mode === item.Name ? "selected" : ""}`} onClick={() => setMode(item.Name)}>
            <i className={`mode-dot ${item.Color}`} />{item.Name}</button>)}</div>
          <label className="sort-field"><ArrowDownUp size={14} /><select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option>Terbaru</option><option>Harga terendah</option></select><ChevronDown size={13} /></label>
        </div>
        <div className="results-caption">
          <span>{showSavedOnly ? <>SIMPANAN KAMU · <strong>{filtered.length}</strong> BAHAN AJAR</> : <>MENAMPILKAN <strong>{filtered.length}</strong> BAHAN AJAR</>}
            {showSavedOnly && <button className="inline-reset" onClick={() => setShowSavedOnly(false)}> · Lihat semua</button>}</span>
          <span className="result-condition"><i /> {currentUser ? "WHATSAPP TERBUKA UNTUK AKUN TERVERIFIKASI" : "MASUK UNTUK LIHAT KONTAK PEMILIK"}</span></div>
        {loadingCatalog ? <div className="no-results"><span><BookOpen size={22} /></span><h3>Memuat katalog...</h3>
          <p>Menghubungkan ke server lokal OperBuku.</p></div>
          : filtered.length > 0 ? <div className="book-grid">{filtered.map((item, index) => <BookCard key={item.Id} Item={item}
            Index={index} Liked={liked.includes(item.Id)} ToggleLike={() => toggleLike(item.Id)} Open={() => setSelected(item)} />)}</div>
            : <div className="no-results"><span>{showSavedOnly ? <Heart size={22} /> : <Search size={22} />}</span>
              <h3>{showSavedOnly ? "Daftar simpanan masih kosong" : "Belum ada yang cocok"}</h3>
              <p>{showSavedOnly ? "Tekan ikon hati pada bahan ajar untuk menyimpannya di sini." : "Coba kata pencarian atau filter yang berbeda."}</p>
              <button onClick={() => {
                setShowSavedOnly(false); setMode("Semua"); setSearch(""); setFaculty("Semua jurusan"); setCampus("Semua kampus"); setSemester("Semua semester");
              }}>{showSavedOnly ? "Jelajahi semua bahan ajar" : "Hapus semua filter"}</button></div>}
        {!loadingCatalog && filtered.length > 0 && <div className="catalog-end"><Check size={14} />Menampilkan semua {filtered.length} bahan ajar</div>}
      </section>
      <section className="closing-note"><div><span className="closing-icon"><CircleHelp size={18} /></span>
        <span><strong>Punya modul yang sudah selesai dipakai?</strong><small>Teruskan ke teman yang membutuhkan. Diktat non-ISBN juga diterima.</small></span></div>
        <button onClick={() => requireAuthenticatedProfile({ type: "openListingModal" })}>Bagikan bahan ajar <ArrowRight size={15} /></button></section>
    </main>

    <footer className="site-footer"><a className="wordmark footer-mark" href="#home"><span className="wordmark-icon"><BookOpen size={17} /></span>
      <span>oper<span>buku</span></span><i>.</i></a><span>Pengetahuan baik saat diteruskan.</span>
      <span>BUAT KAMPUS LEBIH SIRKULAR <Leaf size={12} /></span></footer>

    {selected && <DetailModal Item={selected} CurrentUser={currentUser} Close={() => setSelected(null)}
      Message={waMessage(selected)} RequireLogin={() => requireAuthenticatedProfile({ type: "contactListing", listingId: selected.Id })}
      OnStatusChange={handleStatusChange} OpenDashboard={() => { setSelected(null); openDashboardPanel(); }}
      OnReportSubmitted={(msg) => flash(msg)} />}
    {showListing && currentUser && <ListingModal User={currentUser} Initial={editingListing}
      Close={() => { setShowListing(false); setEditingListing(null); }} Submit={submitListing} />}
    {showDashboard && currentUser && <DashboardModal Items={myListings} Loading={loadingDashboard}
      Close={() => setShowDashboard(false)}
      OnNewListing={() => { setShowDashboard(false); setEditingListing(null); setShowListing(true); }}
      OnEdit={(item) => { setShowDashboard(false); setEditingListing(item); setShowListing(true); }}
      OnStatusChange={handleStatusChange}
      OnWithdraw={handleWithdrawListing} />}
    {showNotifications && currentUser && <NotificationsModal Items={notifications} Close={() => setShowNotifications(false)} />}
    {showAdminPanel && currentUser?.Role === "admin" && <AdminModal
      Reports={adminReports} Users={adminUsers} Loading={loadingAdmin}
      Close={() => setShowAdminPanel(false)}
      OnResolveReport={handleAdminResolve}
      OnToggleCommunity={handleToggleCommunity}
      OnToggleBlock={handleToggleBlockUser} />}
    {showAuthModal && <AuthModal Close={() => { setShowAuthModal(false); setPendingAction(null); }} Success={handleAuthSuccess} />}
    {showProfileModal && currentUser && <ProfileModal User={currentUser} Close={() => { setShowProfileModal(false); setPendingAction(null); }} Saved={handleProfileSaved} />}
    {toast && <div className="toast"><Check size={17} />{toast}<button onClick={() => setToast("")} aria-label="Tutup"><X size={15} /></button></div>}
  </div>;
}

function BookCard({ Item, Index, Liked, ToggleLike, Open }: {
  Item: Listing; Index: number; Liked: boolean; ToggleLike: () => void; Open: () => void;
}) {
  const modeClass = Item.Distribution === "Hibah" ? "give" : Item.Distribution === "Barter" ? "swap" : "buy";
  return <article className="book-card" style={{ animationDelay: `${Index * 55}ms` }}>
    <button className="book-photo" onClick={Open} aria-label={`Lihat detail ${Item.Title}`}>
      <img src={Item.Image} alt={`Foto ${Item.Title}`} loading="lazy" />
      <span className={`offer-pill ${modeClass}`}>{Item.Distribution === "Beli murah" ? "BELI MURAH" : Item.Distribution.toUpperCase()}</span>
      <span className={`availability ${Item.Availability === "Tersedia" ? "available" : Item.Availability === "Selesai" ? "completed" : "reserved"}`}>
        <i />{Item.Availability.toUpperCase()}</span>
      {Item.IsNew && <span className="new-pill">BARU</span>}
    </button>
    <button className={`favorite-button ${Liked ? "liked" : ""}`} onClick={ToggleLike} aria-label={Liked ? "Hapus dari simpanan" : "Simpan bahan ajar"}>
      <Heart size={16} fill={Liked ? "currentColor" : "none"} /></button>
    <div className="book-info" onClick={Open} role="button" tabIndex={0} onKeyDown={(event) => event.key === "Enter" && Open()}>
      <div className="book-course"><span>{Item.CourseCode}</span><i>·</i><span>{Item.Faculty}</span></div>
      <h3>{Item.Title}</h3><p className="book-author">{Item.Author}</p>
      <div className="book-card-bottom"><span className={`book-price ${Item.Distribution === "Hibah" ? "free-price" : ""}`}>
        {formatPrice(Item.Price)}</span><span className="book-condition">Kondisi <strong>{Item.Condition}/10</strong></span></div>
      <div className="book-card-location"><MapPin size={13} />{Item.Campus}<span>·</span>{Item.MeetingPoint}</div>
    </div>
    <button className="quick-contact" onClick={Open}><MessageCircle size={14} />Lihat detail & hubungi</button>
  </article>;
}

function DetailModal({ Item, CurrentUser, Close, Message, RequireLogin, OnStatusChange, OpenDashboard, OnReportSubmitted }: {
  Item: Listing; CurrentUser: UserProfile | null; Close: () => void; Message: string;
  RequireLogin: () => void;
  OnStatusChange: (listingId: number, status: Exclude<Availability, "Dicabut">) => Promise<void>;
  OpenDashboard: () => void;
  OnReportSubmitted: (message: string) => void;
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportError, setReportError] = useState("");
  const [sendingReport, setSendingReport] = useState(false);

  const canSeeWhatsapp = Boolean(CurrentUser && CurrentUser.ProfileCompleted && !Item.WhatsappHidden && Item.Whatsapp);
  const isOwner = Boolean(CurrentUser && Item.OwnerId === CurrentUser.Id);
  const badgeText = Item.OwnerIsCommunity ? "Komunitas" : "Mahasiswa";

  async function handleSendReport(event: FormEvent) {
    event.preventDefault();
    setReportError("");
    setSendingReport(true);
    try {
      await submitReport(Item.Id, reportReason);
      setReportOpen(false);
      setReportReason("");
      OnReportSubmitted("Laporan telah dikirim ke Admin OperBuku.");
    } catch (error) {
      setReportError(error instanceof Error ? error.message : "Gagal mengirim laporan.");
    } finally {
      setSendingReport(false);
    }
  }

  return <div className="modal-scrim" onMouseDown={(event) => event.target === event.currentTarget && Close()}>
    <section className="detail-modal" role="dialog" aria-modal="true" aria-label={`Detail ${Item.Title}`}>
      <button className="modal-close" onClick={Close} aria-label="Tutup"><X size={19} /></button>
      <div className="detail-image"><img src={Item.Image} alt={`Foto ${Item.Title}`} />
        <span className={`offer-pill ${Item.Distribution === "Hibah" ? "give" : Item.Distribution === "Barter" ? "swap" : "buy"}`}>
          {Item.Distribution === "Beli murah" ? "BELI MURAH" : Item.Distribution.toUpperCase()}</span></div>
      <div className="detail-copy"><div className="detail-course">{Item.CourseCode} <i>·</i> {Item.Course} <i>·</i> {Item.Semester}</div>
        <h2>{Item.Title}</h2><p className="detail-author">oleh {Item.Author}</p>
        <div className="detail-price-line"><strong className={Item.Distribution === "Hibah" ? "free-price" : ""}>{formatPrice(Item.Price)}</strong>
          <span className="condition-score">KONDISI <b>{Item.Condition}/10</b></span></div>
        <div className="condition-box"><div className="condition-head"><span>KONDISI FISIK</span><div className="condition-scale" aria-label={`Kondisi ${Item.Condition} dari 10`}>
          {Array.from({ length: 10 }, (_, index) => <i className={index < Item.Condition ? "filled" : ""} key={index} />)}</div></div>
          <p>{Item.ConditionNote}</p></div>
        {Item.Distribution === "Barter" && <div className="barter-note"><ArrowDownUp size={15} /> Pemilik terbuka untuk barter bahan ajar setara.</div>}
        <div className="meeting-card"><span className="meeting-pin"><MapPin size={17} /></span><span><small>TITIK TEMU COD</small><strong>{Item.MeetingPoint}</strong><i>{Item.Campus}</i></span></div>
        <div className="owner-line"><span className="owner-avatar">{Item.Owner.charAt(0)}</span><span><small>DITAWARKAN OLEH</small><strong>{Item.Owner}</strong></span>
          <span className={`owner-verified ${Item.OwnerIsCommunity ? "community-badge" : ""}`}>
            {Item.OwnerIsCommunity ? <ShieldCheck size={12} /> : <Check size={12} />}{badgeText}</span></div>
        {isOwner ? <div className="owner-controls-box">
          <div className="owner-controls-head"><span>KELOLA STATUS LISTINGMU ({Item.Availability})</span>
            <button type="button" onClick={OpenDashboard}>Buka Dashboard</button></div>
          <div className="owner-controls-actions">
            {Item.Availability === "Tersedia" && <button type="button" onClick={() => OnStatusChange(Item.Id, "Dipesan")}>Tandai Dipesan</button>}
            {Item.Availability === "Dipesan" && <>
              <button type="button" className="primary-status" onClick={() => OnStatusChange(Item.Id, "Selesai")}>COD Selesai</button>
              <button type="button" onClick={() => OnStatusChange(Item.Id, "Tersedia")}>Batal (Tersedia lagi)</button>
            </>}
            {Item.Availability === "Selesai" && <span className="done-note"><Check size={13} />Bahan ajar sudah selesai diserahkan.</span>}
          </div>
        </div> : Item.Availability !== "Tersedia" ? <button className="whatsapp-button unavailable" disabled>
          <Check size={16} />{Item.Availability === "Selesai" ? "Bahan ajar sudah selesai diserahkan" : "Bahan ajar sedang dipesan"}</button>
          : canSeeWhatsapp ? <a className="whatsapp-button" href={`https://wa.me/${Item.Whatsapp}?text=${Message}`} target="_blank" rel="noreferrer">
            <MessageCircle size={17} />Tanya pemilik via WhatsApp <ArrowRight size={16} /></a>
            : <button className="whatsapp-button locked" onClick={RequireLogin}>
              <Lock size={15} />{CurrentUser ? "Lengkapi profil untuk lihat WhatsApp" : "Masuk untuk lihat WhatsApp pemilik"}<ArrowRight size={15} /></button>}
        <p className="direct-note">
          {canSeeWhatsapp ? "Transaksi langsung antar mahasiswa. Tidak ada biaya admin." : "Nomor WhatsApp disembunyikan bagi pengunjung untuk mencegah spam."}
        </p>
        {!isOwner && <div className="report-row">
          {!reportOpen ? <button type="button" className="report-trigger" onClick={() => {
            if (!CurrentUser) { RequireLogin(); return; }
            setReportOpen(true);
          }}><Flag size={12} />Laporkan listing mencurigakan</button>
            : <form className="report-form" onSubmit={handleSendReport}>
              {reportError && <div className="form-error">{reportError}</div>}
              <input required minLength={5} value={reportReason} onChange={(event) => setReportReason(event.target.value)}
                placeholder="Jelaskan masalahnya (mis. penipuan, foto palsu)..." />
              <div className="report-form-actions">
                <button type="button" className="cancel-button" onClick={() => setReportOpen(false)}>Batal</button>
                <button type="submit" className="danger-submit" disabled={sendingReport}>
                  {sendingReport ? "Mengirim..." : "Kirim laporan"}
                </button>
              </div>
            </form>}
        </div>}
      </div>
    </section>
  </div>;
}

function AuthModal({ Close, Success }: { Close: () => void; Success: (user: UserProfile) => Promise<void> }) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = tab === "login"
        ? await loginAccount(email, password)
        : await registerAccount(email, password);
      await Success(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Autentikasi gagal.");
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="modal-scrim" onMouseDown={(event) => event.target === event.currentTarget && Close()}>
    <section className="listing-modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <div className="listing-modal-head"><div><span className="section-eyebrow"><Lock size={13} /> AKUN MAHASISWA</span>
        <h2 id="auth-title">{tab === "login" ? "Masuk ke OperBuku" : "Daftar akun baru"}<span>.</span></h2></div>
        <button className="modal-close" onClick={Close} aria-label="Tutup"><X size={19} /></button></div>
      <div className="auth-tabs">
        <button type="button" className={tab === "login" ? "active" : ""} onClick={() => { setTab("login"); setError(""); }}>Masuk</button>
        <button type="button" className={tab === "register" ? "active" : ""} onClick={() => { setTab("register"); setError(""); }}>Daftar</button>
      </div>
      <form className="listing-form" onSubmit={handleSubmit}>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="form-grid">
          <label className="form-wide">Email kampus (atau email pribadi untuk demo)
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@std.itb.ac.id" />
            <span className="field-hint">Disarankan memakai email kampus (.ac.id / .edu).</span>
          </label>
          <label className="form-wide">Kata sandi
            <input type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Minimal 6 karakter" />
          </label>
        </div>
        {tab === "login" && <div className="demo-accounts">
          <span>Akun demo cepat:</span>
          <div className="demo-pills">
            <button type="button" onClick={() => { setEmail("nadia@std.itb.ac.id"); setPassword("mahasiswa123"); }}>Mahasiswa (Nadia)</button>
            <button type="button" onClick={() => { setEmail("hmif@std.itb.ac.id"); setPassword("komunitas123"); }}>Komunitas (HMIF)</button>
            <button type="button" onClick={() => { setEmail("admin@operbuku.id"); setPassword("admin123"); }}>Admin</button>
          </div>
        </div>}
        <div className="form-actions">
          <button type="button" className="cancel-button" onClick={Close}>Batal</button>
          <button type="submit" className="submit-listing" disabled={submitting}>
            <LogIn size={15} />{submitting ? "Memproses..." : tab === "login" ? "Masuk" : "Daftar sekarang"}
          </button>
        </div>
      </form>
    </section>
  </div>;
}

function ProfileModal({ User: user, Close, Saved }: {
  User: UserProfile; Close: () => void; Saved: (user: UserProfile) => Promise<void>;
}) {
  const [name, setName] = useState(user.Name);
  const [campus, setCampus] = useState(user.Campus || "ITB · Ganesha");
  const [faculty, setFaculty] = useState(user.Faculty || "Informatika");
  const [whatsapp, setWhatsapp] = useState(user.Whatsapp);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const normalizedWa = normalizeWhatsapp(whatsapp);
      const updated = await updateProfile({ name, campus, faculty, whatsapp: normalizedWa });
      await Saved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan profil.");
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="modal-scrim" onMouseDown={(event) => event.target === event.currentTarget && Close()}>
    <section className="listing-modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
      <div className="listing-modal-head"><div><span className="section-eyebrow"><User size={13} /> PROFIL MAHASISWA</span>
        <h2 id="profile-title">{user.ProfileCompleted ? "Edit profilmu" : "Lengkapi profil sekali"}<span>.</span></h2></div>
        <button className="modal-close" onClick={Close} aria-label="Tutup"><X size={19} /></button></div>
      <form className="listing-form" onSubmit={handleSubmit}>
        <p className="profile-intro">Data ini dipakai otomatis saat kamu menitipkan buku agar tidak perlu mengetik ulang.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="form-grid">
          <label className="form-wide">Nama panggilan / organisasi
            <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Contoh: Nadia P." />
          </label>
          <label>Kampus
            <select value={campus} onChange={(event) => setCampus(event.target.value)}>
              {campuses.slice(1).map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>Fakultas / jurusan
            <select value={faculty} onChange={(event) => setFaculty(event.target.value)}>
              {faculties.slice(1).map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="form-wide">Nomor WhatsApp aktif
            <input type="tel" required value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="0812... atau 62812..." />
            <span className="field-hint">Hanya terlihat oleh pengguna lain yang sudah masuk.</span>
          </label>
        </div>
        <div className="form-actions">
          <button type="button" className="cancel-button" onClick={Close}>Nanti saja</button>
          <button type="submit" className="submit-listing" disabled={submitting}>
            <Check size={15} />{submitting ? "Menyimpan..." : "Simpan profil"}
          </button>
        </div>
      </form>
    </section>
  </div>;
}

function DashboardModal({ Items, Loading, Close, OnNewListing, OnEdit, OnStatusChange, OnWithdraw }: {
  Items: Listing[];
  Loading: boolean;
  Close: () => void;
  OnNewListing: () => void;
  OnEdit: (item: Listing) => void;
  OnStatusChange: (listingId: number, status: Exclude<Availability, "Dicabut">) => Promise<void>;
  OnWithdraw: (listingId: number) => Promise<void>;
}) {
  const countAvailable = Items.filter((item) => item.Availability === "Tersedia").length;
  const countReserved = Items.filter((item) => item.Availability === "Dipesan").length;
  const countDone = Items.filter((item) => item.Availability === "Selesai").length;

  return <div className="modal-scrim" onMouseDown={(event) => event.target === event.currentTarget && Close()}>
    <section className="listing-modal dashboard-modal" role="dialog" aria-modal="true" aria-labelledby="dashboard-title">
      <div className="listing-modal-head">
        <div><span className="section-eyebrow"><LayoutDashboard size={13} /> KELOLA BAHAN AJAR</span>
          <h2 id="dashboard-title">Dashboard bukuku<span>.</span></h2></div>
        <button className="modal-close" onClick={Close} aria-label="Tutup"><X size={19} /></button>
      </div>
      <div className="dashboard-body">
        <div className="dashboard-stats">
          <div className="stat-box"><strong>{countAvailable}</strong><span>Tersedia</span></div>
          <div className="stat-box"><strong>{countReserved}</strong><span>Dipesan</span></div>
          <div className="stat-box"><strong>{countDone}</strong><span>Selesai</span></div>
          <button type="button" className="sell-button" onClick={OnNewListing}><Plus size={14} />Titip baru</button>
        </div>
        {Loading ? <p className="dashboard-empty">Memuat daftar buku milikmu...</p>
          : Items.length === 0 ? <div className="dashboard-empty">
            <p>Kamu belum menitipkan bahan ajar apa pun.</p>
            <button type="button" className="submit-listing" onClick={OnNewListing}><Plus size={14} />Titipkan buku pertama</button>
          </div>
            : <div className="dashboard-list">{Items.map((item) => <article key={item.Id} className="dashboard-item">
              <img src={item.Image} alt={item.Title} />
              <div className="dashboard-item-info">
                <div className="dashboard-item-meta">
                  <span>{item.CourseCode}</span>
                  <span className={`dash-status ${item.Availability.toLowerCase()}`}>{item.Availability}</span>
                  <span>{item.Distribution} · {formatPrice(item.Price)}</span>
                </div>
                <h3>{item.Title}</h3>
                <p>{item.MeetingPoint} · Kondisi {item.Condition}/10</p>
              </div>
              <div className="dashboard-item-actions">
                {item.Availability === "Tersedia" && <button type="button" onClick={() => OnStatusChange(item.Id, "Dipesan")}>
                  Tandai Dipesan</button>}
                {item.Availability === "Dipesan" && <>
                  <button type="button" className="primary-status" onClick={() => OnStatusChange(item.Id, "Selesai")}>
                    Tandai Selesai</button>
                  <button type="button" onClick={() => OnStatusChange(item.Id, "Tersedia")}>
                    Batal (Tersedia)</button>
                </>}
                {item.Availability !== "Selesai" && <button type="button" onClick={() => OnEdit(item)}>
                  <Edit3 size={12} />Edit</button>}
                <button type="button" className="danger-btn" onClick={() => OnWithdraw(item.Id)}>
                  <Trash2 size={12} />Cabut</button>
              </div>
            </article>)}</div>}
      </div>
    </section>
  </div>;
}

function ListingModal({ User: user, Initial, Close, Submit }: {
  User: UserProfile;
  Initial: Listing | null;
  Close: () => void;
  Submit: (event: FormEvent<HTMLFormElement>, uploadedImage: string) => Promise<string | null>;
}) {
  const [distribution, setDistribution] = useState<Distribution>(Initial?.Distribution || "Hibah");
  const [price, setPrice] = useState(String(Initial?.Price ?? 0));
  const [imageUrl, setImageUrl] = useState(Initial?.Image || "");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isPaid = distribution === "Beli murah";

  function handleDistributionChange(next: Distribution) {
    setDistribution(next);
    setFormError("");
    if (next !== "Beli murah") {
      setPrice("0");
    } else if (price === "0") {
      setPrice("15000");
    }
  }

  function handlePhotoSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFormError("Format foto harus JPG, PNG, atau WEBP.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setFormError("Ukuran foto maksimal 3 MB.");
      return;
    }
    setFormError("");
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === "string" ? reader.result : "";
        const uploaded = await uploadPhoto(result);
        setImageUrl(uploaded);
      } catch (error) {
        setFormError(error instanceof Error ? error.message : "Gagal mengunggah foto.");
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.onerror = () => {
      setUploadingPhoto(false);
      setFormError("Gagal membaca file foto.");
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    setFormError("");
    setSubmitting(true);
    const error = await Submit(event, imageUrl);
    setSubmitting(false);
    if (error) {
      setFormError(error);
    }
  }

  return <div className="modal-scrim" onMouseDown={(event) => event.target === event.currentTarget && Close()}>
    <section className="listing-modal" role="dialog" aria-modal="true" aria-labelledby="listing-title">
      <div className="listing-modal-head"><div><span className="section-eyebrow"><Leaf size={13} /> {Initial ? "PERBARUI LISTING" : "TERUSKAN MANFAAT"}</span>
        <h2 id="listing-title">{Initial ? "Sunting bahan ajar" : "Titipkan bahan ajar"}<span>.</span></h2></div>
        <button className="modal-close" onClick={Close} aria-label="Tutup"><X size={19} /></button></div>
      <form className="listing-form" onSubmit={handleSubmit}>
        <div className="form-section-label">TENTANG BAHAN AJAR</div>
        {formError && <div className="form-error" role="alert">{formError}</div>}
        <div className="photo-upload-box">
          {imageUrl ? <img src={imageUrl} alt="Pratinjau foto bahan ajar" className="photo-preview" />
            : <div className="photo-placeholder"><ImagePlus size={20} /><span>Belum ada foto riil</span></div>}
          <div className="photo-upload-controls">
            <label className="upload-button">
              <ImagePlus size={14} />{uploadingPhoto ? "Mengunggah..." : imageUrl ? "Ganti foto buku" : "Unggah foto riil buku"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoSelect} disabled={uploadingPhoto} hidden />
            </label>
            {imageUrl && <button type="button" className="clear-photo-btn" onClick={() => setImageUrl("")}>Hapus foto</button>}
            <span className="field-hint">Format JPG, PNG, atau WEBP (maks. 3 MB).</span>
          </div>
        </div>
        <div className="form-grid"><label>Judul bahan ajar<input name="Title" required defaultValue={Initial?.Title} placeholder="Contoh: Diktat Kalkulus II" /></label>
          <label>Penulis<input name="Author" required defaultValue={Initial?.Author} placeholder="Nama penulis / dosen" /></label>
          <label>Mata kuliah<input name="Course" required defaultValue={Initial?.Course} placeholder="Contoh: Kalkulus II" /></label>
          <label>Kode mata kuliah<input name="CourseCode" required defaultValue={Initial?.CourseCode} placeholder="Contoh: MA2121" /></label>
          <label>Fakultas / jurusan<select name="Faculty" defaultValue={Initial?.Faculty || user.Faculty || "Informatika"}>{faculties.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Kampus<select name="Campus" defaultValue={Initial?.Campus || user.Campus || "ITB · Ganesha"}>{campuses.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Semester sasaran<select name="Semester" defaultValue={Initial?.Semester || "Semester 1"}>{SEMESTERS.map((item) =>
            <option key={item}>{item}</option>)}</select></label>
          <label>Skema<select name="Distribution" value={distribution} onChange={(event) => handleDistributionChange(event.target.value as Distribution)}>
            <option value="Hibah">Hibah</option><option value="Barter">Barter</option><option value="Beli murah">Beli murah</option></select></label>
          <label>Harga (Rp)<input name="Price" type="number" min={isPaid ? 1 : 0} value={isPaid ? price : "0"}
            onChange={(event) => setPrice(event.target.value)} disabled={!isPaid} required={isPaid} />
            {!isPaid && <span className="field-hint">Otomatis gratis untuk {distribution}</span>}</label>
          <label>Kondisi fisik (1–10)<input name="Condition" type="number" min="1" max="10" defaultValue={Initial?.Condition ?? 8} required /></label>
          <label className="form-wide">Catatan kondisi<input name="ConditionNote" required defaultValue={Initial?.ConditionNote} placeholder="Ceritakan kondisi, coretan, atau halaman yang kurang" /></label>
          <label>Titik temu COD<input name="MeetingPoint" required defaultValue={Initial?.MeetingPoint} placeholder="Contoh: Perpustakaan pusat" /></label>
          <label>Nama panggilan<input name="Owner" required defaultValue={Initial?.Owner || user.Name} placeholder="Contoh: Nadia P." /></label>
          <label className="form-wide">Nomor WhatsApp<input name="Whatsapp" type="tel" required defaultValue={Initial?.Whatsapp || user.Whatsapp} placeholder="0812... atau 62812..." /></label>
        </div>
        <div className="form-footnote"><MapPin size={14} />Serah terima langsung di area kampus, tanpa ongkos kirim.</div>
        <div className="form-actions"><button type="button" className="cancel-button" onClick={Close}>Batal</button>
          <button type="submit" className="submit-listing" disabled={submitting || uploadingPhoto}>
            {Initial ? <Check size={15} /> : <Plus size={16} />}
            {submitting ? "Menyimpan..." : Initial ? "Simpan perubahan" : "Terbitkan di katalog"}</button></div>
      </form>
    </section>
  </div>;
}

function NotificationsModal({ Items, Close }: { Items: AppNotification[]; Close: () => void }) {
  return <div className="modal-scrim" onMouseDown={(event) => event.target === event.currentTarget && Close()}>
    <section className="listing-modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="notif-title">
      <div className="listing-modal-head">
        <div><span className="section-eyebrow"><Bell size={13} /> KOTAK MASUK</span>
          <h2 id="notif-title">Notifikasi akun<span>.</span></h2></div>
        <button className="modal-close" onClick={Close} aria-label="Tutup"><X size={19} /></button>
      </div>
      <div className="dashboard-body">
        {Items.length === 0 ? <p className="dashboard-empty">Belum ada notifikasi dari sistem atau Admin.</p>
          : <div className="notif-list">{Items.map((item) => <div key={item.Id} className="notif-item">
            <p>{item.Message}</p>
            <small>{new Date(item.CreatedAt).toLocaleString("id-ID")}</small>
          </div>)}</div>}
      </div>
    </section>
  </div>;
}

function AdminModal({ Reports, Users: users, Loading, Close, OnResolveReport, OnToggleCommunity, OnToggleBlock }: {
  Reports: AdminReport[];
  Users: UserProfile[];
  Loading: boolean;
  Close: () => void;
  OnResolveReport: (reportId: number, action: "takedown" | "block_owner" | "dismiss", adminNote: string) => Promise<void>;
  OnToggleCommunity: (userId: number, nextState: boolean) => Promise<void>;
  OnToggleBlock: (userId: number, nextState: boolean) => Promise<void>;
}) {
  const [tab, setTab] = useState<"reports" | "users">("reports");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const pendingCount = Reports.filter((item) => item.Status === "pending").length;

  return <div className="modal-scrim" onMouseDown={(event) => event.target === event.currentTarget && Close()}>
    <section className="listing-modal dashboard-modal" role="dialog" aria-modal="true" aria-labelledby="admin-title">
      <div className="listing-modal-head">
        <div><span className="section-eyebrow"><ShieldAlert size={13} /> MODERASI PLATFORM</span>
          <h2 id="admin-title">Panel Admin<span>.</span></h2></div>
        <button className="modal-close" onClick={Close} aria-label="Tutup"><X size={19} /></button>
      </div>
      <div className="auth-tabs">
        <button type="button" className={tab === "reports" ? "active" : ""} onClick={() => setTab("reports")}>
          <Flag size={13} /> Laporan masuk ({pendingCount})
        </button>
        <button type="button" className={tab === "users" ? "active" : ""} onClick={() => setTab("users")}>
          <Users size={13} /> Pengguna & Komunitas ({users.length})
        </button>
      </div>
      <div className="dashboard-body">
        {Loading ? <p className="dashboard-empty">Memuat data moderasi...</p>
          : tab === "reports" ? (Reports.length === 0 ? <p className="dashboard-empty">Belum ada laporan listing masuk.</p>
            : <div className="dashboard-list">{Reports.map((report) => <article key={report.Id} className="admin-report-card">
              <div className="admin-report-head">
                <span className={`dash-status ${report.Status}`}>{report.Status}</span>
                <span>{report.ListingCourseCode} · {report.ListingTitle}</span>
                <small>Status listing: {report.ListingAvailability}</small>
              </div>
              <p className="report-reason"><strong>Alasan pelapor ({report.ReporterName}):</strong> {report.Reason}</p>
              <p className="report-owner">Pemilik: {report.OwnerName} ({report.OwnerEmail}) {report.OwnerIsBlocked ? "· Akun Diblokir" : ""}</p>
              {report.Status === "pending" ? <div className="admin-action-box">
                <input
                  value={notes[report.Id] ?? ""}
                  onChange={(event) => setNotes((prev) => ({ ...prev, [report.Id]: event.target.value }))}
                  placeholder="Catatan notifikasi untuk pemilik (opsional)..."
                />
                <div className="dashboard-item-actions">
                  <button type="button" className="danger-btn"
                    onClick={() => OnResolveReport(report.Id, "takedown", notes[report.Id] || "")}>
                    Turunkan listing
                  </button>
                  <button type="button" className="danger-btn"
                    onClick={() => OnResolveReport(report.Id, "block_owner", notes[report.Id] || "")}>
                    Blokir akun & turunkan
                  </button>
                  <button type="button"
                    onClick={() => OnResolveReport(report.Id, "dismiss", notes[report.Id] || "")}>
                    Abaikan
                  </button>
                </div>
              </div> : report.AdminNote && <p className="admin-note-done">Catatan Admin: {report.AdminNote}</p>}
            </article>)}</div>)
            : (users.length === 0 ? <p className="dashboard-empty">Belum ada akun mahasiswa terdaftar.</p>
              : <div className="dashboard-list">{users.map((user) => <article key={user.Id} className="admin-user-card">
                <div className="dashboard-item-info">
                  <div className="dashboard-item-meta">
                    <span>{user.Email}</span>
                    {user.IsCommunity && <span className="dash-status tersedia">Komunitas</span>}
                    {user.IsBlocked && <span className="dash-status blocked">Diblokir</span>}
                  </div>
                  <h3>{user.Name || "(Profil belum diisi)"}</h3>
                  <p>{user.Campus || "-"} · {user.Faculty || "-"}</p>
                </div>
                <div className="dashboard-item-actions">
                  <button type="button" className={user.IsCommunity ? "" : "primary-status"}
                    onClick={() => OnToggleCommunity(user.Id, !user.IsCommunity)}>
                    <ShieldCheck size={12} />{user.IsCommunity ? "Cabut Komunitas" : "Beri Badge Komunitas"}
                  </button>
                  <button type="button" className={user.IsBlocked ? "" : "danger-btn"}
                    onClick={() => OnToggleBlock(user.Id, !user.IsBlocked)}>
                    {user.IsBlocked ? "Buka Blokir" : "Blokir Akun"}
                  </button>
                </div>
              </article>)}</div>)}
      </div>
    </section>
  </div>;
}

export default App;
