/*  */
// import { reactive } from "./reactive";

// const obj = {
//   a: 1,
//   b: 2
// }

// const r = reactive(obj);
// console.log(r.a);

// r.a = 10;

// 如果代理的是同一个对象的处理
// import { reactive } from "./reactive";

// const obj = {
//   a: 1,
//   b: 2
// }

// const state1 = reactive(obj);
// const state2 = reactive(obj);

// console.log(state1 === state2);

// 如果对代理对象再进行代理的处理
// import { reactive } from "./reactive";

// const obj = {
//   a: 1,
//   b: 2
// }

// const state1 = reactive(obj);
// const state2 = reactive(state1);

// console.log(state1 === state2);

import { reactive } from './reactive';

const obj = {
  a: 1,
  b: 2,
  get c() {
    console.log('get c', this);
    return this.a + this.b;
  },
};

const state1 = reactive(obj);

function fn() {
  void state1.c;
}

fn();

// export {
//   ref,
//   shallowRef,
//   isRef,
//   toRef,
//   toValue,
//   toRefs,
//   unref,
//   proxyRefs,
//   customRef,
//   triggerRef,
//   type Ref,
//   type MaybeRef,
//   type MaybeRefOrGetter,
//   type ToRef,
//   type ToRefs,
//   type UnwrapRef,
//   type ShallowRef,
//   type ShallowUnwrapRef,
//   type RefUnwrapBailTypes,
//   type CustomRefFactory,
// } from './ref'
// export {
//   reactive,
//   readonly,
//   isReactive,
//   isReadonly,
//   isShallow,
//   isProxy,
//   shallowReactive,
//   shallowReadonly,
//   markRaw,
//   toRaw,
//   toReactive,
//   toReadonly,
//   type Raw,
//   type DeepReadonly,
//   type ShallowReactive,
//   type UnwrapNestedRefs,
//   type Reactive,
//   type ReactiveMarker,
// } from './reactive'
// export {
//   computed,
//   type ComputedRef,
//   type WritableComputedRef,
//   type WritableComputedOptions,
//   type ComputedGetter,
//   type ComputedSetter,
//   type ComputedRefImpl,
// } from './computed'
// export {
//   effect,
//   stop,
//   enableTracking,
//   pauseTracking,
//   resetTracking,
//   onEffectCleanup,
//   ReactiveEffect,
//   EffectFlags,
//   type ReactiveEffectRunner,
//   type ReactiveEffectOptions,
//   type EffectScheduler,
//   type DebuggerOptions,
//   type DebuggerEvent,
//   type DebuggerEventExtraInfo,
// } from './effect'
// export {
//   trigger,
//   track,
//   ITERATE_KEY,
//   ARRAY_ITERATE_KEY,
//   MAP_KEY_ITERATE_KEY,
// } from './dep'
// export {
//   effectScope,
//   EffectScope,
//   getCurrentScope,
//   onScopeDispose,
// } from './effectScope'
// export { reactiveReadArray, shallowReadArray } from './arrayInstrumentations'
// export { TrackOpTypes, TriggerOpTypes, ReactiveFlags } from './constants'
// export {
//   watch,
//   getCurrentWatcher,
//   traverse,
//   onWatcherCleanup,
//   WatchErrorCodes,
//   type WatchOptions,
//   type WatchScheduler,
//   type WatchStopHandle,
//   type WatchHandle,
//   type WatchEffect,
//   type WatchSource,
//   type WatchCallback,
//   type OnCleanup,
// } from './watch'
