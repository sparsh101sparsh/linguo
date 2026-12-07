let opening;

function database() {
  if (!opening) opening = new Promise((resolve,reject)=>{
    const request=indexedDB.open("linguo",1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore("projects",{keyPath:"id"});
      db.createObjectStore("catalog",{keyPath:"id"});
      db.createObjectStore("state");
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close(); opening=null;};
      resolve(db);
    };
  }).catch(error=>{opening=null; throw error;});
  return opening;
}

async function transaction(stores, mode, queue) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,mode);
    tx.onabort=()=>reject(tx.error || new Error("Local save was interrupted."));
    try {
      const request=queue(tx);
      tx.oncomplete=()=>resolve(request?.result);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export const loadProject=id=>transaction(["projects"],"readonly",tx=>tx.objectStore("projects").get(id));
export const catalog=()=>transaction(["catalog"],"readonly",tx=>tx.objectStore("catalog").getAll());
export const activeId=()=>transaction(["state"],"readonly",tx=>tx.objectStore("state").get("active"));

export function putProject(project) {
  return transaction(["projects","catalog","state"],"readwrite",tx=>{
    tx.objectStore("projects").put(project);
    tx.objectStore("catalog").put({id:project.id,name:project.config.name,
      generation:project.snapshots.at(-1).generation,updatedAt:Date.now()});
    tx.objectStore("state").put(project.id,"active");
  });
}

export function removeProject(id, isActive) {
  return transaction(["projects","catalog","state"],"readwrite",tx=>{
    tx.objectStore("projects").delete(id);
    tx.objectStore("catalog").delete(id);
    if (isActive) tx.objectStore("state").delete("active");
  });
}
