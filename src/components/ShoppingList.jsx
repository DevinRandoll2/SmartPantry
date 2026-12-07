
import React, { useEffect, useState } from 'react';
import { getFirebaseClient } from '../services/firestoreInventory';

const localKey = user => `smartpantry_shopping_${user}`;

function readLocal(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(saved)) return [];

    return saved
      .filter(item => item && typeof item.name === 'string' && item.name.trim())
      .map(item => ({
        id: String(item.id || crypto.randomUUID()),
        name: item.name.trim().slice(0, 90),
        done: Boolean(item.done),
        createdAt: String(item.createdAt || new Date().toISOString()),
        updatedAt: String(
          item.updatedAt || item.createdAt || new Date().toISOString()
        )
      }));
  } catch {
    return [];
  }
}

const sortItems = values =>
  [...values].sort((a, b) =>
    String(b.createdAt || '').localeCompare(
      String(a.createdAt || '')
    )
  );

export default function ShoppingList({
  userKey = 'guest',
  cloudStatus = 'local'
}) {
  const isGuest = userKey === 'guest';
  const storageKey = localKey(userKey);

  const [localItems, setLocalItems] = useState(
    () => readLocal(storageKey)
  );
  const [cloudItems, setCloudItems] = useState([]);
  const [loaded, setLoaded] = useState(isGuest);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState('');

  const [localSources, setLocalSources] = useState(() =>
    isGuest
      ? []
      : [
          {
            key: storageKey,
            label: 'Saved shopping items for this account'
          },
          {
            key: localKey('guest'),
            label: 'Guest shopping items on this device'
          }
        ].filter(source => readLocal(source.key).length)
  );

  // Guest shopping list: saved on this device.
  useEffect(() => {
    if (!isGuest) return;

    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(localItems)
      );
    } catch {
      setError(
        'Could not save shopping items on this device.'
      );
    }
  }, [isGuest, storageKey, localItems]);

  // Account shopping list: real-time Firestore subscription.
  useEffect(() => {
    if (isGuest) return;

    if (cloudStatus !== 'synced') {
      setLoaded(false);
      return;
    }

    let cancelled = false;
    let unsubscribe = () => {};

    setLoaded(false);
    setError('');

    getFirebaseClient()
      .then(({ db, storeSdk }) => {
        if (cancelled) return;

        const collection = storeSdk.collection(
          db,
          'users',
          userKey,
          'shopping'
        );

        unsubscribe = storeSdk.onSnapshot(
          collection,
          snapshot => {
            if (cancelled) return;

            const next = snapshot.docs.map(entry => ({
              id: entry.id,
              name: String(entry.data().name || ''),
              done: Boolean(entry.data().done),
              createdAt: String(entry.data().createdAt || ''),
              updatedAt: String(entry.data().updatedAt || '')
            }));

            setCloudItems(sortItems(next));
            setLoaded(true);
            setError('');
          },
          cause => {
            if (cancelled) return;

            setLoaded(false);
            setError(
              `Shopping list sync failed: ${cause.message}. ` +
              'Check Firestore shopping rules.'
            );
          }
        );
      })
      .catch(cause => {
        if (!cancelled) {
          setLoaded(false);
          setError(
            `Could not connect to Firebase: ${cause.message}`
          );
        }
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userKey, isGuest, cloudStatus]);

  const items = isGuest
    ? sortItems(localItems)
    : cloudItems;

  const toBuy = items.filter(item => !item.done);
  const purchased = items.filter(item => item.done);

  const progress = items.length
    ? Math.round(100 * purchased.length / items.length)
    : 0;

  const ready =
    isGuest || (cloudStatus === 'synced' && loaded);

  async function withCloud(action) {
    setPending(true);
    setError('');

    try {
      const { db, storeSdk } = await getFirebaseClient();
      await action(db, storeSdk);
      return true;
    } catch (cause) {
      setError(
        `Unable to save shopping list: ${cause.message}`
      );
      return false;
    } finally {
      setPending(false);
    }
  }

  async function add(event) {
    event.preventDefault();

    if (!ready || pending) return;

    const name = draft.trim().replace(/\s+/g, ' ').slice(0, 90);
    if (!name) return;

    const now = new Date().toISOString();

    const entry = {
      id: crypto.randomUUID(),
      name,
      done: false,
      createdAt: now,
      updatedAt: now
    };

    if (isGuest) {
      setLocalItems(previous => [entry, ...previous]);
      setDraft('');
      return;
    }

    const success = await withCloud(async (db, sdk) => {
      await sdk.setDoc(
        sdk.doc(db, 'users', userKey, 'shopping', entry.id),
        {
          name: entry.name,
          done: entry.done,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt
        }
      );
    });

    if (success) setDraft('');
  }

  async function toggle(item) {
    if (!ready || pending) return;

    if (isGuest) {
      setLocalItems(previous =>
        previous.map(row =>
          row.id === item.id
            ? {
                ...row,
                done: !row.done,
                updatedAt: new Date().toISOString()
              }
            : row
        )
      );
      return;
    }

    await withCloud(async (db, sdk) => {
      await sdk.updateDoc(
        sdk.doc(db, 'users', userKey, 'shopping', item.id),
        {
          done: !item.done,
          updatedAt: new Date().toISOString()
        }
      );
    });
  }

  async function remove(item) {
    if (!ready || pending) return;

    if (isGuest) {
      setLocalItems(previous =>
        previous.filter(row => row.id !== item.id)
      );
      return;
    }

    await withCloud(async (db, sdk) => {
      await sdk.deleteDoc(
        sdk.doc(db, 'users', userKey, 'shopping', item.id)
      );
    });
  }

  async function clearPurchased() {
    if (!purchased.length || !ready || pending) return;

    if (isGuest) {
      setLocalItems(previous =>
        previous.filter(item => !item.done)
      );
      return;
    }

    await withCloud(async (db, sdk) => {
      for (
        let start = 0;
        start < purchased.length;
        start += 200
      ) {
        const batch = sdk.writeBatch(db);

        purchased.slice(start, start + 200).forEach(item => {
          batch.delete(
            sdk.doc(
              db,
              'users',
              userKey,
              'shopping',
              item.id
            )
          );
        });

        await batch.commit();
      }
    });
  }

  // Import any shopping items previously saved locally.
  async function importLocalSource(source) {
    if (!ready || pending) return;

    const sourceItems = readLocal(source.key);

    if (!sourceItems.length) {
      setLocalSources(previous =>
        previous.filter(entry => entry.key !== source.key)
      );
      return;
    }

    const alreadySynced = new Set(
      cloudItems.map(item => item.id)
    );

    const toImport = sourceItems.filter(
      item => !alreadySynced.has(item.id)
    );

    const success = await withCloud(async (db, sdk) => {
      for (
        let start = 0;
        start < toImport.length;
        start += 200
      ) {
        const batch = sdk.writeBatch(db);

        toImport.slice(start, start + 200).forEach(item => {
          batch.set(
            sdk.doc(
              db,
              'users',
              userKey,
              'shopping',
              item.id
            ),
            {
              name: item.name,
              done: item.done,
              createdAt: item.createdAt.slice(0, 40),
              updatedAt: item.updatedAt.slice(0, 40)
            }
          );
        });

        await batch.commit();
      }
    });

    if (success) {
      try {
        localStorage.removeItem(source.key);
      } catch {}

      setLocalSources(previous =>
        previous.filter(entry => entry.key !== source.key)
      );
    }
  }

  function renderItem(item) {
    return (
      <li
        key={item.id}
        className={item.done ? 'is-done' : ''}
      >
        <label>
          <input
            type="checkbox"
            checked={item.done}
            disabled={!ready || pending}
            onChange={() => toggle(item)}
          />
          <span>{item.name}</span>
        </label>

        <button
          type="button"
          aria-label={`Remove ${item.name}`}
          disabled={!ready || pending}
          onClick={() => remove(item)}
        >
          ✕
        </button>
      </li>
    );
  }

  return (
    <section
      className="sp-shopping"
      aria-label="Shopping list"
    >
      <div className="sp-section-heading">
        <div>
          <span className="sp-kicker">
            SHOPPING PLANNER
          </span>
          <h2>Your shopping list</h2>
        </div>

        <span className="sp-soft-badge">
          {toBuy.length} to buy
        </span>
      </div>

      <p className="sp-insight-note">
        {isGuest
          ? 'Saved on this device. Sign in to use a shared shopping list.'
          : 'Synced through your signed-in Firebase account across your household devices.'}
      </p>

      {!isGuest && cloudStatus !== 'synced' && (
        <p
          className="sp-storage-error"
          role="status"
        >
          {cloudStatus === 'loading'
            ? 'Connecting your shopping list…'
            : 'Sign in and connect to Firestore to edit your shared list.'}
        </p>
      )}

      {!isGuest &&
        cloudStatus === 'synced' &&
        !loaded &&
        !error && (
          <p
            className="sp-insight-note"
            role="status"
          >
            Loading shared shopping list…
          </p>
        )}

      {error && (
        <p className="sp-storage-error" role="alert">
          {error}
        </p>
      )}

      {ready &&
        !isGuest &&
        localSources.map(source => (
          <div
            className="sp-import-notice"
            key={source.key}
          >
            <span>
              {source.label} can be imported once
              into this shared list.
            </span>

            <button
              type="button"
              disabled={pending}
              onClick={() => importLocalSource(source)}
            >
              Import {readLocal(source.key).length}
            </button>
          </div>
        ))}

      <div className="sp-shopping-progress">
        <div className="sp-shopping-progress-header">
          <strong>Shopping progress</strong>
          <span>
            {purchased.length} of {items.length} picked up
          </span>
        </div>

        <div
          className="sp-shop-progress-track"
          role="progressbar"
          aria-label="Shopping list completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>

      <form
        onSubmit={add}
        className="sp-shopping-form"
      >
        <input
          aria-label="Grocery to buy"
          type="text"
          placeholder="Add milk, bread, apples..."
          value={draft}
          maxLength={90}
          disabled={!ready || pending}
          onChange={event =>
            setDraft(event.target.value)
          }
        />

        <button
          type="submit"
          disabled={!draft.trim() || !ready || pending}
        >
          {pending ? 'Saving…' : 'Add'}
        </button>
      </form>

      {!items.length && ready ? (
        <div className="sp-shopping-empty">
          <span aria-hidden="true">🛍️</span>
          <strong>Your list is clear</strong>
          <p>
            Add groceries you need for your next
            shopping trip.
          </p>
        </div>
      ) : (
        <>
          {toBuy.length > 0 && (
            <div className="sp-shop-group">
              <h3>
                Still to buy <span>{toBuy.length}</span>
              </h3>

              <ul className="sp-shopping-list">
                {toBuy.map(renderItem)}
              </ul>
            </div>
          )}

          {purchased.length > 0 && (
            <div className="sp-shop-group">
              <div className="sp-shop-group-head">
                <h3>
                  Picked up <span>{purchased.length}</span>
                </h3>

                <button
                  type="button"
                  className="sp-clear-bought"
                  disabled={!ready || pending}
                  onClick={clearPurchased}
                >
                  Clear purchased
                </button>
              </div>

              <ul className="sp-shopping-list">
                {purchased.map(renderItem)}
              </ul>
            </div>
          )}
        </>
      )}

      <div className="sp-shop-help">
        <strong>Quick tip</strong>
        <p>
          Tap the checkbox when you purchase an item.
          Groceries are only added to your pantry when
          you scan or save them in SmartPantry.
        </p>
      </div>
    </section>
  );
}
