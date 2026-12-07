import React, { useEffect, useMemo, useRef, useState } from "react";
import AddItem from "./components/AddItem";
import SearchFilter from "./components/SearchFilter";
import DashboardStats from "./components/DashboardStats";
import QuickScan from "./components/QuickScan";
import OnboardingGuide from "./components/OnboardingGuide";
import CloudAccount from "./components/CloudAccount";
import InventorySync from "./components/InventorySync";
import HouseholdPanel from "./components/HouseholdPanel";
import ReminderPanel from "./components/ReminderPanel";
import MobileBottomNav from "./components/MobileBottomNav";
import PantryCompactList from "./components/PantryCompactList";
import CategoryScreen from "./components/CategoryScreen";
import PantryInsights from "./components/PantryInsights";
import ShoppingList from "./components/ShoppingList";

import {
  firebaseConfigured,
  getFirebaseClient,
  saveCloudItem,
  removeCloudItem,
  importLocalToCloud,
  newItemsToImport,
  cloudItemsWithLocalPreviews,
  consumeCloudItem,
  useOneUnit,
  cleanMemberName
} from "./services/firestoreInventory";

import { getExpirationStatus } from "./utils/expirationUtils";
import { saveLocalInventory } from "./utils/localInventoryStorage";
import { localClock } from "../shared/reminderPlan.mjs";

export default function App() {
  const [localInventory, setLocalInventory] = useState(() => {
    const saved = localStorage.getItem("smartpantry_inventory");
    try {
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [cloudUser, setCloudUser] = useState(null);
  const [cloudInventory, setCloudInventory] = useState([]);
  const [cloudStatus, setCloudStatus] = useState(
    firebaseConfigured ? "loading" : "local"
  );
  const [cloudError, setCloudError] = useState("");
  const [cloudPreviews, setCloudPreviews] = useState({});
  const [householdActivities, setHouseholdActivities] = useState([]);
  const [activityError, setActivityError] = useState("");
  const [memberName, setMemberName] = useState(
    () => localStorage.getItem("smartpantry_household_member") || ""
  );
  const [busyId, setBusyId] = useState(null);
  const [activeView, setActiveView] = useState("home");
  const [pantryTab, setPantryTab] = useState("active");

  // Appearance preference
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("smartpantry_theme") === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.dataset.spTheme = theme;
    try {
      localStorage.setItem("smartpantry_theme", theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("smartpantry_household_member", memberName);
  }, [memberName]);

  const [showTutorial, setShowTutorial] = useState(
    () => localStorage.getItem("smartpantry_tutorial_seen") !== "yes"
  );

  // Firebase authentication and inventory sync
  useEffect(() => {
    if (!firebaseConfigured) return;

    let alive = true;
    let stopAuth = () => {};
    let stopInventory = () => {};
    let stopActivity = () => {};
    let currentUid = null;

    getFirebaseClient()
      .then(({ auth, db, authSdk, storeSdk }) => {
        if (!alive) return;

        stopAuth = authSdk.onAuthStateChanged(
          auth,
          user => {
            currentUid = user?.uid || null;
            stopInventory();
            stopActivity();

            setHouseholdActivities([]);
            setActivityError("");
            setCloudUser(
              user ? { uid: user.uid, email: user.email } : null
            );
            setCloudInventory([]);
            setCloudPreviews({});
            setCloudError("");

            if (!user) {
              setCloudStatus("local");
              return;
            }

            setCloudStatus("loading");

            const itemsRef = storeSdk.collection(
              db, "users", user.uid, "items"
            );

            const activityQuery = storeSdk.query(
              storeSdk.collection(db, "users", user.uid, "activity"),
              storeSdk.orderBy("at", "desc"),
              storeSdk.limit(25)
            );

            stopActivity = storeSdk.onSnapshot(
              activityQuery,
              snapshot => {
                if (!alive || currentUid !== user.uid) return;

                setHouseholdActivities(
                  snapshot.docs.map(entry => ({
                    ...entry.data(),
                    id: entry.id
                  }))
                );
                setActivityError("");
              },
              error => {
                if (alive && currentUid === user.uid) {
                  setActivityError(error.message);
                }
              }
            );

            stopInventory = storeSdk.onSnapshot(
              itemsRef,
              snapshot => {
                if (!alive || currentUid !== user.uid) return;

                setCloudInventory(
                  snapshot.docs.map(entry => ({
                    ...entry.data(),
                    id: entry.id
                  }))
                );
                setCloudStatus("synced");
                setCloudError("");
              },
              error => {
                if (!alive || currentUid !== user.uid) return;

                setCloudError(
                  error.message ||
                  "Cannot load your cloud inventory. Check Firestore rules."
                );
                setCloudStatus("error");
              }
            );
          },
          error => {
            if (alive) {
              setCloudError(error.message);
              setCloudStatus("error");
            }
          }
        );
      })
      .catch(error => {
        if (alive) {
          setCloudError(error.message);
          setCloudStatus("error");
        }
      });

    return () => {
      alive = false;
      stopInventory();
      stopActivity();
      stopAuth();
    };
  }, []);

  const inventory = useMemo(
    () =>
      cloudUser
        ? cloudStatus === "synced"
          ? cloudItemsWithLocalPreviews(
              cloudInventory,
              localInventory
            ).map(item => ({
              ...item,
              ...(cloudPreviews[item.id]
                ? {
                    image: cloudPreviews[item.id].image,
                    dateImage: cloudPreviews[item.id].dateImage
                  }
                : {})
            }))
          : []
        : localInventory,
    [
      cloudUser,
      cloudStatus,
      cloudInventory,
      localInventory,
      cloudPreviews
    ]
  );

  const localImportCount =
    cloudUser && cloudStatus === "synced"
      ? newItemsToImport(localInventory, cloudInventory).length
      : 0;

  const syncFailure = error =>
    setCloudError(
      `Could not save inventory: ${error.message}. Verify your connection and Firebase rules.`
    );

  const person = () => cleanMemberName(memberName);

  // Inventory actions
  const saveItem = item => {
    if (cloudUser) {
      setCloudPreviews(previous => ({
        ...previous,
        [item.id]: {
          image: item.image || null,
          dateImage: item.dateImage || null
        }
      }));

      void saveCloudItem(
        cloudUser.uid,
        item,
        person(),
        "added"
      ).catch(syncFailure);
    } else {
      setLocalInventory(current => [
        item,
        ...current.filter(existing => existing.id !== item.id)
      ]);
    }
  };

  const editItemInStore = item => {
    if (cloudUser) {
      void saveCloudItem(
        cloudUser.uid,
        item,
        person(),
        "edited"
      ).catch(syncFailure);
    } else {
      setLocalInventory(current =>
        current.map(old => old.id === item.id ? item : old)
      );
    }
  };

  const removeItemFromStore = id => {
    if (cloudUser) {
      void removeCloudItem(
        cloudUser.uid,
        id,
        inventory.find(item => item.id === id),
        person()
      ).catch(syncFailure);
    } else {
      setLocalInventory(current =>
        current.filter(item => item.id !== id)
      );
    }
  };

  const importGuestItems = async () => {
    if (!cloudUser || cloudStatus !== "synced") {
      throw new Error("Cloud inventory has not connected yet.");
    }

    return importLocalToCloud(
      cloudUser.uid,
      localInventory,
      cloudInventory
    );
  };

  const closeTutorial = () => {
    localStorage.setItem("smartpantry_tutorial_seen", "yes");
    setShowTutorial(false);
  };

  const [showAddItem, setShowAddItem] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [, setCalendarDay] = useState(() => localClock().date);

  useEffect(() => {
    const update = () => setCalendarDay(localClock().date);
    const timer = setInterval(update, 60000);

    document.addEventListener("visibilitychange", update);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const storageWarned = useRef(false);

  useEffect(() => {
    const result = saveLocalInventory(localInventory);

    if (
      (!result.ok || result.photosDropped) &&
      !storageWarned.current
    ) {
      storageWarned.current = true;

      window.alert(
        result.ok
          ? "Browser storage is nearly full, so older photos were not kept on this device. Your items were saved."
          : "Browser storage is full and your latest changes could not be saved. Delete old items, or sign in to sync to the cloud."
      );
    }
  }, [localInventory]);

  const addItem = item => {
    saveItem({
      ...item,
      id: crypto.randomUUID(),
      used: false,
      createdAt: new Date().toISOString()
    });

    setShowAddItem(false);
    setAdvancedMode(false);
    setActiveView("pantry");
    setPantryTab("active");
  };

  const updateItem = updatedItem => {
    editItemInStore(updatedItem);
    setEditingItem(null);
    setShowAddItem(false);
    setAdvancedMode(false);
    setActiveView("pantry");
  };

  const deleteItem = id => {
    if (
      !window.confirm(
        "Are you sure you want to permanently delete this item?"
      )
    ) return;

    removeItemFromStore(id);
  };

  const useItem = async (id, all = false) => {
    if (busyId) return;

    const item = inventory.find(entry => entry.id === id);
    if (!item) return;

    if (
      all &&
      !window.confirm(
        `Mark all ${item.quantity} of ${item.product} as used?`
      )
    ) return;

    setBusyId(id);

    try {
      if (cloudUser) {
        await consumeCloudItem(
          cloudUser.uid,
          id,
          person(),
          all
        );
      } else {
        setLocalInventory(current =>
          current.map(entry => {
            if (entry.id !== id || entry.used) return entry;

            const at = new Date().toISOString();

            return all
              ? {
                  ...entry,
                  used: true,
                  usedAt: at,
                  updatedAt: at,
                  usedBy: person(),
                  updatedBy: person()
                }
              : useOneUnit(entry, at, person());
          })
        );
      }
    } catch (error) {
      syncFailure(error);
    } finally {
      setBusyId(null);
    }
  };

  // Navigation and scanner
  const startEdit = item => {
    setEditingItem(item);
    setShowAddItem(true);
    setAdvancedMode(true);
    setActiveView("scan");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelForm = () => {
    setShowAddItem(false);
    setEditingItem(null);
    setAdvancedMode(false);
    setActiveView("pantry");
  };

  const openSmartScan = () => {
    setEditingItem(null);
    setShowAddItem(true);
    setAdvancedMode(false);
    setActiveView("scan");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigate = view => {
    setActiveView(view);

    if (view !== "scan") {
      setShowAddItem(false);
      setEditingItem(null);
      setAdvancedMode(false);
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  };

  const openCategory = category => {
    setSearch(category);
    setLocationFilter("All");
    setStatusFilter("All");
    setPantryTab("active");
    setActiveView("pantry");
  };

  // Dashboard and expiration data
  const activeInventory = inventory.filter(item => !item.used);
  const archivedInventory = inventory.filter(item => item.used);

  const attentionItems = activeInventory.filter(item => {
    const status = getExpirationStatus(item.date);
    return (
      status.className === "expired" ||
      status.className === "soon"
    );
  });

  const expiringSoonItems = attentionItems.filter(
    item => getExpirationStatus(item.date).className === "soon"
  );

  const expiredItems = attentionItems.filter(
    item => getExpirationStatus(item.date).className === "expired"
  );

  const viewTitles = {
    home: "Home",
    pantry: "Pantry Item List",
    categories: "Category List",
    alerts: "Alerts",
    profile: "Profile",
    shopping: "Shopping List",
    scan: editingItem ? "Edit Grocery" : "Scan Item"
  };

  return (
    <div className="app mobile-shell">
      <header className="mobile-app-header">
        <div className="mobile-header-inner">
          <div className="mobile-header-brand">
            <img
              src="/icons/header-logo.png?v=3"
              alt=""
              width="36"
              height="36"
            />
            <div>
              <strong>
                {viewTitles[activeView] || "SmartPantry"}
              </strong>
              <small>SmartPantry</small>
            </div>
          </div>

          <div className="mobile-header-actions">
            <button
              type="button"
              aria-label="How SmartPantry works"
              onClick={() => {
                setActiveView("home");
                setShowTutorial(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              ?
            </button>

            <button
              type="button"
              aria-label="Scan grocery"
              onClick={openSmartScan}
            >
              ＋
            </button>
          </div>
        </div>
      </header>

      <main className="container mobile-container">
        {showTutorial && activeView === "home" && (
          <OnboardingGuide
            onClose={closeTutorial}
            onStartScan={openSmartScan}
          />
        )}

        {/* HOME DASHBOARD */}
        {activeView === "home" && (
          <section className="mobile-screen home-screen">
            {cloudUser && cloudStatus === "loading" && (
              <div className="attention-banner" role="status">
                Loading your private Firestore inventory…
              </div>
            )}

            {cloudUser && cloudStatus === "error" && (
              <div className="attention-banner" role="alert">
                Cloud inventory unavailable. Your guest inventory
                remains saved on this device. Sign out to view it.
              </div>
            )}

            <DashboardStats
              items={activeInventory}
              onQuickAdd={openSmartScan}
            />

            <PantryInsights items={inventory} />

            <button
              type="button"
              className="home-shop-launch"
              onClick={() => navigate("shopping")}
            >
              <span aria-hidden="true">🛒</span>

              <span>
                <strong>Shopping list</strong>
                <small>Plan your next grocery trip</small>
              </span>

              <span aria-hidden="true">›</span>
            </button>

            <button
              type="button"
              className={`home-alert-summary ${
                attentionItems.length ? "has-alerts" : "clear"
              }`}
              onClick={() => navigate("alerts")}
            >
              <span
                className="home-alert-icon"
                aria-hidden="true"
              >
                🔔
              </span>

              <span>
                <strong>
                  {attentionItems.length
                    ? `${attentionItems.length} ${
                        attentionItems.length === 1
                          ? "item needs"
                          : "items need"
                      } attention`
                    : "No expiration alerts right now"}
                </strong>

                <small>
                  {attentionItems.length
                    ? attentionItems
                        .slice(0, 3)
                        .map(item => item.product)
                        .join(", ")
                    : "SmartPantry will warn you 4 days, 1 day, and on the saved date."}
                </small>
              </span>

              <span aria-hidden="true">›</span>
            </button>

            <InventorySync
              user={cloudUser}
              cloudStatus={cloudStatus}
              cloudError={cloudError}
              importCount={localImportCount}
              onImport={importGuestItems}
              onOpenProfile={() => navigate("profile")}
            />
          </section>
        )}

        {/* PROFILE */}
        {activeView === "profile" && (
          <section className="mobile-screen profile-screen">
            <CloudAccount
              user={cloudUser}
              cloudStatus={cloudStatus}
            />

            <div className="theme-preference">
              <div>
                <strong>Appearance</strong>
                <small>Choose a comfortable display theme</small>
              </div>

              <button
                type="button"
                aria-pressed={theme === "dark"}
                onClick={() =>
                  setTheme(current =>
                    current === "light" ? "dark" : "light"
                  )
                }
              >
                {theme === "light"
                  ? "🌙 Dark mode"
                  : "☀️ Light mode"}
              </button>
            </div>

            <HouseholdPanel
              user={cloudUser}
              status={cloudStatus}
              memberName={memberName}
              onMemberNameChange={setMemberName}
              activities={householdActivities}
              error={activityError}
            />
          </section>
        )}

        {/* PANTRY ITEM LIST */}
        {activeView === "pantry" && (
          <section className="mobile-screen pantry-screen">
            <div
              className="pantry-segmented"
              role="tablist"
              aria-label="Pantry list type"
            >
              <button
                type="button"
                role="tab"
                aria-selected={pantryTab === "active"}
                className={
                  pantryTab === "active" ? "active" : ""
                }
                onClick={() => setPantryTab("active")}
              >
                Pantry Items <span>{activeInventory.length}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={pantryTab === "archive"}
                className={
                  pantryTab === "archive" ? "active" : ""
                }
                onClick={() => setPantryTab("archive")}
              >
                Archive Items <span>{archivedInventory.length}</span>
              </button>
            </div>

            <SearchFilter
              search={search}
              setSearch={setSearch}
              locationFilter={locationFilter}
              setLocationFilter={setLocationFilter}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
            />

            <PantryCompactList
              items={
                pantryTab === "active"
                  ? activeInventory
                  : archivedInventory
              }
              search={search}
              locationFilter={locationFilter}
              statusFilter={statusFilter}
              onDelete={deleteItem}
              onUsed={id => useItem(id, false)}
              onFinish={id => useItem(id, true)}
              busyId={busyId}
              onEdit={startEdit}
            />
          </section>
        )}

        {/* CATEGORIES */}
        {activeView === "categories" && (
          <CategoryScreen
            items={activeInventory}
            onOpenCategory={openCategory}
          />
        )}

        {/* ALERTS */}
        {activeView === "alerts" && (
          <section className="mobile-screen alerts-screen">
            <div className="screen-intro warm-alerts-intro">
              <div
                className="alerts-intro-icon"
                aria-hidden="true"
              >
                🔔
              </div>

              <div>
                <h2>Expiration reminders</h2>
                <p>
                  Stay ahead of spoilage with phone alerts and a
                  clear view of what needs attention.
                </p>
              </div>
            </div>

            <ReminderPanel
              user={cloudUser}
              cloudStatus={cloudStatus}
              inventory={inventory}
            />

            <div className="alert-group soon-group">
              <div className="alerts-list-heading">
                <h3>⌛ Expiring Soon</h3>
                <span>{expiringSoonItems.length}</span>
              </div>

              <PantryCompactList
                items={expiringSoonItems}
                search=""
                locationFilter="All"
                statusFilter="All"
                onDelete={deleteItem}
                onUsed={id => useItem(id, false)}
                onFinish={id => useItem(id, true)}
                busyId={busyId}
                onEdit={startEdit}
              />
            </div>

            <div className="alert-group expired-group">
              <div className="alerts-list-heading">
                <h3>⚠ Expired</h3>
                <span>{expiredItems.length}</span>
              </div>

              <PantryCompactList
                items={expiredItems}
                search=""
                locationFilter="All"
                statusFilter="All"
                onDelete={deleteItem}
                onUsed={id => useItem(id, false)}
                onFinish={id => useItem(id, true)}
                busyId={busyId}
                onEdit={startEdit}
              />
            </div>
          </section>
        )}

        {/* SHOPPING LIST */}
        {activeView === "shopping" && (
          <section className="mobile-screen shopping-screen">
           <ShoppingList
  key={cloudUser?.uid || 'guest'}
  userKey={cloudUser?.uid || 'guest'}
  cloudStatus={cloudStatus}
/>
          </section>
        )}

        {/* SMART SCAN */}
        {activeView === "scan" && (
          <section className="mobile-screen scan-screen">
            {!showAddItem && (
              <div className="scan-launch-card">
                <div>📷</div>
                <h2>Smart Scan</h2>
                <p>
                  Photograph the product and its printed date,
                  then review the detected details before saving.
                </p>

                <button
                  type="button"
                  className="primary-button"
                  onClick={openSmartScan}
                >
                  Start scan
                </button>
              </div>
            )}

            {showAddItem && !advancedMode && !editingItem && (
              <QuickScan
                onAdd={addItem}
                onCancel={cancelForm}
                onAdvanced={() => setAdvancedMode(true)}
              />
            )}

            {showAddItem && (advancedMode || editingItem) && (
              <>
                {!editingItem && (
                  <button
                    className="back-to-scan"
                    type="button"
                    onClick={() => setAdvancedMode(false)}
                  >
                    ← Return to camera Smart Scan
                  </button>
                )}

                <AddItem
                  onAdd={addItem}
                  onUpdate={updateItem}
                  editItem={editingItem}
                  onCancel={cancelForm}
                />
              </>
            )}
          </section>
        )}
      </main>

      <MobileBottomNav
        active={activeView}
        onChange={navigate}
        onScan={openSmartScan}
        attentionCount={attentionItems.length}
      />
    </div>
  );
}
