// let activeEffect = null;
// export function effect(fn) {
//   activeEffect = fn;
//   fn();
//   activeEffect = null;
// }

// export function reactive(obj) {
//   const effectMap = {};
//   return new Proxy(obj, {
//     get(target, key) {
//       if (activeEffect) {
//         if (!effectMap[key]) effectMap[key] = [];
//         effectMap[key].push(activeEffect);
//       }
//       return target[key];
//     },
//     set(target, key, val) {
//       target[key] = val;
//       console.log('派发更新', key, val);
//       effectMap[key]?.forEach(fn => fn());
//       return true;
//     },
//   });
// }

// export function ref(value) {
//   return reactive({ value });
// }
// ==============================================
// let activeEffect = null;
// const targetMap = new WeakMap();

// function track(target, key) {
//   if (!activeEffect) return;
//   let depsMap = targetMap.get(target);
//   if (!depsMap) targetMap.set(target, (depsMap = new Map()));
//   let dep = depsMap.get(key);
//   if (!dep) depsMap.set(key, (dep = new Set()));
//   dep.add(activeEffect);
// }

// function trigger(target, key) {
//   const depsMap = targetMap.get(target);
//   if (!depsMap) return;
//   const dep = depsMap.get(key);
//   dep?.forEach(effect => effect());
// }

// export function effect(fn) {
//   const runner = () => {
//     activeEffect = runner;
//     try {
//       fn();
//     } finally {
//       activeEffect = null;
//     }
//   };
//   runner();
//   return runner;
// }

// export function reactive(obj) {
//   return new Proxy(obj, {
//     get(target, key, receiver) {
//       track(target, key);
//       const res = Reflect.get(target, key, receiver);
//       return typeof res === 'object' && res !== null ? reactive(res) : res;
//     },
//     set(target, key, val, receiver) {
//       const old = target[key];
//       const res = Reflect.set(target, key, val, receiver);
//       if (val !== old) trigger(target, key);
//       return res;
//     },
//   });
// }

// export function ref(value) {
//   return reactive({ value });
// }

// ===============================================
// index.js
let activeEffect = null;
const targetMap = new WeakMap();

function track(target, key) {
  if (!activeEffect) return;
  let depsMap = targetMap.get(target);
  if (!depsMap) targetMap.set(target, (depsMap = new Map()));
  let dep = depsMap.get(key);
  if (!dep) depsMap.set(key, (dep = new Set()));
  dep.add(activeEffect);
  activeEffect.deps.push(dep);
}

function trigger(target, key) {
  const depsMap = targetMap.get(target);
  if (!depsMap) return;
  const dep = depsMap.get(key);
  if (!dep) return;
  console.log('trigger', key, 'effects count=', dep.size);
  const effects = new Set(dep);
  effects.forEach(effect => {
    if (effect.scheduler) effect.scheduler();
    else effect();
  });
}

function cleanupEffect(runner) {
  runner.deps.forEach(dep => dep.delete(runner));
  runner.deps.length = 0;
}

export function effect(fn, options = {}) {
  const runner = () => {
    cleanupEffect(runner);
    const prev = activeEffect;
    activeEffect = runner;
    try {
      return fn();
    } finally {
      //   activeEffect = null;
      activeEffect = prev; // 恢复，不是置 null
    }
  };

  runner.deps = [];
  runner.scheduler = options.scheduler;
  runner.lazy = options.lazy;
  if (!options.lazy) runner();
  return runner;
}

export function reactive(obj) {
  return new Proxy(obj, {
    get(target, key, receiver) {
      track(target, key);
      const res = Reflect.get(target, key, receiver);
      return typeof res === 'object' && res !== null ? reactive(res) : res;
    },
    set(target, key, val, receiver) {
      const old = target[key];
      const res = Reflect.set(target, key, val, receiver);
      if (val !== old) trigger(target, key);
      return res;
    },
  });
}

export function ref(value) {
  return reactive({ value });
}

export function computed(getter) {
  let value;
  let dirty = true;
  let runner;
  const obj = {
    get value() {
      console.log('get value, dirty=', dirty, 'activeEffect=', !!activeEffect);
      if (dirty) {
        value = runner();
        dirty = false;
      }
      track(obj, 'value');
      return value;
    },
  };
  runner = effect(getter, {
    lazy: true,
    scheduler() {
      console.log('computed scheduler, dirty=', dirty);
      if (!dirty) {
        dirty = true;
        trigger(obj, 'value');
      }
    },
  });

  return obj;
}

function traverse(value, seen = new Set()) {
  if (typeof value !== 'object' || value === null || seen.has(value))
    return value;
  seen.add(value);
  for (const key in value) traverse(value[key], seen);
  return value;
}

export function watch(source, cb) {
  let getter;
  if (typeof source === 'function') {
    getter = source;
  } else {
    getter = () => traverse(source);
  }

  let oldValue;
  let runner;
  const job = () => {
    const newValue = runner();
    if (newValue !== oldValue) {
      cb(newValue, oldValue);
      oldValue = newValue;
    }
  };
  runner = effect(getter, {
    lazy: true,
    scheduler: job,
  });

  oldValue = runner();
}
