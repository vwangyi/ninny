import { reactive, toRaw } from './reactive';
import { hasChanged, isArray, isObject } from './utils';
import { track, trigger } from './effect';
import { TrackOpTypes, TriggerOpTypes } from './operations';

const convert = <T>(val: T): T => {
  return isObject(val) ? reactive(val) : val;
};
class ObjectRefImpl<T extends object, K extends keyof T> {
  public readonly __v_isRef = true;
  constructor(
    private _object: T,
    private _key: K,
  ) {}

  get value() {
    return this._object[this._key];
  }

  set value(newVal) {
    this._object[this._key] = newVal;
  }
}
class RefImpl<T> {
  private _value: T;
  public readonly __v_isRef = true;

  constructor(
    private _rawValue: T,
    private readonly _shallow: boolean,
  ) {
    this._value = _shallow ? _rawValue : convert(_rawValue);
  }

  get value() {
    track(toRaw(this), TrackOpTypes.GET, 'value');
    return this._value;
  }

  set value(newVal) {
    if (hasChanged(toRaw(newVal), this._rawValue)) {
      this._rawValue = newVal;
      this._value = this._shallow ? newVal : convert(newVal);
      trigger(toRaw(this), TriggerOpTypes.SET, 'value', newVal);
    }
  }
}

export interface Ref<T = any> {
  value: T;
}

export function isRef<T>(r: Ref<T> | unknown): r is Ref<T>;
export function isRef(r: any): r is Ref {
  return Boolean(r && r.__v_isRef === true);
}

export function ref(value?: any): any {
  return createRef(value);
}
export function shallowRef(value?: any): any {
  return createRef(value, true);
}

function createRef(rawValue: unknown, shallow = false) {
  // 如果rawValue是ref对象，直接返回
  if (isRef(rawValue)) {
    return rawValue;
  }

  // 其他情况，我们通过RefImpl类来实现
  return new RefImpl(rawValue, shallow);
}

// export function toRef<T extends object, K extends keyof T>(
//   object: T,
//   key: K,
// ): Ref<T[K]> {
//   return isRef(object[key])
//     ? object[key]
//     : (new ObjectRefImpl(object, key) as Ref<T[K]>);
// }
export function toRef<T extends object, K extends keyof T>(
  object: T,
  key: K,
): Ref<T[K]> {
  return (
    isRef(object[key]) ? object[key] : new ObjectRefImpl(object, key)
  ) as Ref<T[K]>;
}

export type ToRefs<T = any> = { [K in keyof T]: Ref<T[K]> };

export function toRefs<T extends object>(object: T): ToRefs<T> {
  const ret: any = isArray(object) ? new Array(object.length) : {};
  for (const key in object) {
    ret[key] = toRef(object, key);
  }
  return ret;
}

export type shallowUnwrapRef<T> = {
  [K in keyof T]: T[K] extends Ref<infer V> ? V : T[K];
};

// export function unref<T>(ref: T): T extends Ref<infer V> ? V : T {
//   return isRef(ref) ? (ref.value as any) : ref;
// }

export function unref<T>(ref: T): T extends Ref<infer V> ? V : T {
  return (isRef(ref) ? ref.value : ref) as T extends Ref<infer V> ? V : T;
}
export const shallowUnwrapHandlers: ProxyHandler<any> = {
  get: (target, key, reactive) => unref(Reflect.get(target, key, reactive)),
  set: (target, key, value, reactive) => {
    const oldValue = target[key];
    if (isRef(oldValue) && !isRef(value)) {
      oldValue.value = value;
      return true;
    }

    return Reflect.set(target, key, value, reactive);
  },
};

export function proxyRefs<T extends object>(
  objectWithRefs: T,
): shallowUnwrapRef<T> {
  return new Proxy(objectWithRefs, shallowUnwrapHandlers);
}
