import { schema, type Recipe } from "../../sound/recipe";

export type Entry = { id: string; recipe: Recipe };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("museeka.sounds", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("sounds", { keyPath: "id" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

// Only refresh the list after the transaction commits (quota errors can
// arrive after a successful put). Names need not be unique.
export async function library(change?: Entry | string): Promise<Entry[]> {
  const db = await open();
  try {
    const items = await new Promise<Entry[]>((resolve, reject) => {
      const tx = db.transaction("sounds", change ? "readwrite" : "readonly");
      const store = tx.objectStore("sounds");
      if (typeof change === "string") store.delete(change);
      else if (change) store.put(change);
      const request = store.getAll();
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
    return items
      .filter((item) => schema.safeParse(item.recipe).success)
      .sort((a, b) => a.recipe.name.localeCompare(b.recipe.name));
  } finally {
    db.close();
  }
}
