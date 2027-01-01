# 熟练使用Vue2/Vue3，研究过源码响应式系统、模版编译原理、diff算法，可结合源码解决实际业务问题。

# 想象写vue文件哪些是重点 / 核心重要的需要能做到直接写出来

## 响应式数据

1. 数据响应式是 数据和函数的关联。
2. 数据是指响应式数据，比如 ref reactive props data函数。
3. 函数是指被监控的函数 比如 模版render函数 watch的第一个参数getter computed的getter watchEffect的回调。
4. 关联是指 被监控的函数中需要读取响应式数据的某个属性。当响应式数据被修改，被监控的函数就会重新运行。

## 数据响应式实现原理

getter：当读取数据时，记录是哪些函数读取数据
setter：当修改数据时，就调用之前记录的函数。
实现原理是 依赖收集 派发更新 defineProperty Proxy 引出 设计模式观察者模式 和 发布订阅模式

## defineProperty 和 Proxy 区别

1. defineProperty缺点  针对 单个属性的监听，Proxy 的好处proxy是针对整个对象监听，可以解决defineProperty的所有缺点
2.

defineProperty 的缺点：
1 只是针对单个属性监听
2 后续追加的属性 不支持监听
3 影响原数组方法修改 也不支持监听, 需要重写数组修改自身的方法
3. defineProperty 虽然支持数组的修改的监听 但仍然采用 重写数组方法 是为了解决 $set

- Vue 2 为什么不能检测数组索引修改？ defineProperty 可以监听索引，但出于性能考虑 Vue 没做。因为数组可能很大，监听每个索引成本高，所以只 hack 了 7 个变异方法。

Proxy缺点 不能兼容IE，导致整个vue3不支持IE

vue2是Watcher vue3是effect

为什么用 Proxy 而不是 Object.defineProperty
这是面试高频对比点，回答时抓三个核心差异：

维度 Vue2（defineProperty） Vue3（Proxy）
新增/删除属性 无法直接拦截，需要 Vue.set/Vue.delete set/deleteProperty 陷阱直接支持
数组索引与长度 需要重写数组方法（push/pop等）来变相监听 直接拦截数组的索引读写和 length 变化
初始化性能 递归遍历所有属性并逐个定义 getter/setter 惰性代理，只有访问到嵌套对象时才递归转换

## 追问 2：为什么解构 reactive 对象会丢失响应式？

因为解构拿到的是属性值的一个快照，后续读写的是这个局部变量，不再经过原对象的 Proxy 陷阱，自然无法触发 track/trigger。解决方式是用 toRefs 把每个属性转成独立的 ref。

## 观察者模式 和 发布订阅模式 区别

追问 3：Vue3 响应式有什么局限性？
Proxy 只能拦截对象属性的访问，无法直接追踪普通局部变量。另外，Map/Set 等集合类型需要专门的 collectionHandlers 来重写方法，不是靠普通属性陷阱实现的。深度响应式在数据量大时仍有性能开销，可用 shallowReactive/shallowRef 优化。

## nextTick / 异步批量更新

Vue采用异步批量更新策略，数据变化后不会立即更新 DOM，而是把 Watcher 放入队列，nextTick 的回调会在队列清空、DOM 更新后执行。

- nextTick 和响应式有什么关系？ Vue 的更新是异步批量的。数据变化后不会立即更新 DOM，而是把 Watcher 放入队列，nextTick 的回调会在队列清空、DOM 更新后执行。

追问 4：trigger 之后是立刻同步执行 effect 吗？
不是。Vue3 的更新是批量异步的：trigger 会把 effect 推入队列，等当前同步代码执行完后，在微任务中统一刷新。同一个 effect 在同一批次内被多次触发只会执行一次，并且会按依赖关系排序（比如 computed 先于依赖它的渲染 effect 重算）。

## Vue.set / Vue.delete

### ===============================================

### 响应式系统

### 模版编译原理

1. key
2.

### diff算法

### 生命周期相关

### 组件通信相关

### 内置组件

1. 异步组件

### store相关

### 路由相关

### ===============================================

## 异步批量更新

. Scheduler 调度器
queueJob / queuePostFlushCb

组件更新队列与 nextTick 的关系

flushPreFlushCbs / flushPostFlushCbs

这是“异步批量更新”的实现载体，建议单独列。

## 异步批量更新

vue采用异步批量更新策略 好处是 缺点是

```vue
<script setup>
import { ref } from 'vue';
const count = 0;
const rCount = ref(count);
for (let i = 0; i < 5; ++i) {
  rCount.value = i;
}
</script>
<template>
  <div>{{ rCount }}</div>
</template>
```

```vue
<script setup>
import { ref } from 'vue';
const count = 0;
const rCount = ref(count);
for (let i = 0; i < 5; ++i) {
  setTimeout(() => (rCount.value = i), 0);
}
</script>
<template>
  <div>{{ rCount }}</div>
</template>
```

答案：左边1次，右边5次。
解释：当数据发生变化，会被Object.defineProperty(vue2)或 new Proxy(vue3)监听到，监听到之后会把调用渲染
函数，但渲染函数不是立即执行，而是会放到一个微任务队列中 Promise.reslove().then()(vue3)或 nextTick(vue2)
，等待当前所有同步代码执行完成后，会调用微任务，一次过更新内容。
vue2: vue2/src/core/observer/scheduler.ts -> queueWatcher -> nextTick
vue3: vue3/packages/reactivity/src/deferredComputed.ts -> tick

## ref 和 reactive 区别

ref：可以放任意类型（数字、字符串、对象、数组），脚本里要 .value，模板自动解包；
• reactive：只能接收对象 / 数组 / Map / Set，不能直接放基本类型，直接访问属性，没有 .value；
• 官方现在更推荐优先用 ref，因为它规避了 reactive 的引用替换、解构丢响应的坑。

reactive1. 不能直接给 state 整体赋值新对象，会断开代理引用，响应失效：

reactive 整体赋值 会丢掉响应式 ref整体赋值不会丢
reactive解构也会丢响应式 ref可以解构
超大列表、不需要深层监听：shallowRef / shallowReactive，减少依赖追踪开销

ref与reactive 是 Vue 3 新推出的主要 API 之一，它们主要用于响应式数据的创建。

1、在 Vue 3 中 reactive 能做的，ref 也能做，reactive 不能做的，ref 也能做。

2、ref 函数创建的响应式数据，在模板中可以直接被使用，在 JS 中需要通过 .value 的形式才能使用。Reactive操作数据与读取数据：均不需要.value。

3、ref 函数可以接收原始数据类型与引用数据类型。reactive 函数只能接收引用数据类型，比如对象。

4、ref 底层还是使用 reactive 来做，ref 是在 reactive 上在进行了封装，增强了其能力，使它支持了对原始数据类型的处理。

追问 1：ref 和 reactive 的响应式原理有什么不同？
reactive 用 Proxy 代理整个对象。ref 对基本类型用 getter/setter 包装一个 { value } 对象；如果传入的是对象，内部会转交给 reactive 处理。

## watch和comouted区别

computed只能是同步的 ，watch 可以同步可以异步

推荐优先有watch 方便后续改为异步获取数据。

```js
import { ref, computed, watch } from 'vue'

const a = ref(1);
const b = computed({
  set(v) {
    a.value = v;
  },
  get() {
    return a.value;
  }
})

const c = watch(() => a.value, (newValue, oldValue) => {
  console.log(newValue, oldValue)
})

const props = defineProps({});
const data = ref(1);
watch(() => props.xxx, async () => {
  await nextTick();
  data.value = [props.xxx + 1]
},
{
  immediate: true,
  flush: 'pre',  // dom更新前调用
  flush: 'post', // dom更新后调用
  flush: 'sync', // 数据变化后立即同步执行 （ 慎用 会打破vue的异步批量更新优化 性能差）
})
const data = computed(() => props.xxx)


1. watch需要手动指定依赖源 watcheffct 用哪个依赖哪个
2. watch需要手动配置是否初始化执行一次 watcheffct默认立即执行一次
3. watch可以拿到旧值 watcheffct拿不到旧值
4. watch颗粒度更细 可以通过if判断执行 watchedfct一定会执行 无法通过if拦截

computed watch watchEffect

deep: true, // 开启深度监听 注意有性能问题 慎用
deep: 3, // vue3.5+ 可以传数字 表示深度为3层
immediate: true, // 初始化时 立即执行一次
once: true, // 只监听一次 Vue3.4+


暂停监听
恢复监听
停止监听

挂载时监听
卸载时取消监听
```

watch 在 KeepAlive 下

问题：watch和computed有什么区别?
computed :
计算属性： computed是用于创建计算属性的方式，它依赖于Vue的响应式系统来进行数据追踪。当依赖的数据
发生变化时，计算属性会自动重新计算，而且只在必要时才重新计算。
缓存：计算属性具有缓存机制，只有在它依赖的数据发生变化时，计算属性才会重新计算。这意味着多次访问同
一个计算属性会返回相同的结果，而不会重复计算。
无副作用：计算属性应当是无副作用的，它们只是基于数据的计算，并不会修改数据本身。
用于模板中：计算属性通常用于模板中，以便在模板中显示派生数据。
必须同步：只对同步代码中的依赖响应。
飞书用户と
侦听数据：watch用于监视数据的变化，你可以监视一个或多个数据的变化，以执行自定义的响应操作。
副作用操作： watch中的回调函数可以执行副作用操作，例如发送网络请求、手动操作DOM，或执行其他需要
的逻辑。
不缓存：
watch中的回调函数会在依赖数据变化时立即被触发，不会像computed那样具有缓存机制。
用于监听数据变化： watch通常用于监听数据的变化，而不是用于在模板中显示数据。
支持异步：在检测数据变化后，可进行同步或异步操作

## watch 和 watchEffect区别

## toRef 和 toRefs

toRef() 和 toRefs() 可以继续保持原响应式。比如 传入props 。传入 解构的reactive()
toRef() / toRefs()：用于保持响应性地解构响应式对象。直接解构 reactive() 对象会丢失响应性，而
toRefs() 直接传对象
toRef() 是 第一个参数传对象，第二个参数传对象的某个属性

toRef和toRefs 包裹 props。可以保持props的响应式链接， 而用 ref包裹props 是重新创建一个响应式 和之前的props断开链接

toRef() toRefs() toRef(props, 'data', {}) 和 toRefs(props) 都是为了让响应式数据保持链接

```js
export function useWatchHistory(props) {
  const { name, style } = toRefs(props);
  console.log(name.value, style.value);
  const data = toRef(props, 'data');
  console.log(data.value);
  return { name, style, data };
}
import { useWatchHistory } from '';
const { name, style } = useWatchHistory(props);
```

先一句话区分：
• toRef：拿一个对象的属性，生成一个和原对象保持联动的 ref（不是复制值）
• toRefs：批量把 reactive 对象所有属性转为 ref，是 toRef 的批量版
• toValue：把 ref、getter、普通值“拆开”拿到最终值，Vue3.3+ 新增，偏向安全取值

✅ 传入 reactive 对象：得到的 ref 具备完整响应联动，改了能更新页面（最常用场景）
• ✅ 传入普通 JS 对象：ref 和原属性双向同步，但对象本身不是响应式，不会驱动视图
• ✅ 传入 ref 里面的对象：比如 const data = ref({name:'x'})，toRefs(data.value) 也能用
• ❌ 不能传基本类型（数字、字符串），会报错
面试一句话

## isRef / unref / toValue

isRef() 用于判断一个值是否为 ref 对象。
unref()是 如果传入的是 ref 则返回.value，否则返回原值，返回值会丢失响应式。
toValue 和 unref 有什么区别
unref 和 toValve区别是 传getter时 tovalve是getter的值 unref是函数本身。都会丢失响应式

## customRef / triggerRef

customRef()：创建一个自定义的 ref，允许你显式地控制其依赖追踪和触发更新的行为，常用于实现防抖/节流等高级功能。

shallowXxx 是浅监听 优化性能。shallowReadonly shallowRef() / shallowReactive()
triggerRef()：手动触发与 shallowRef 关联的副作用，用于在浅层 ref 的内部属性变更后强制更新。

## watch第二个参数回调

watch的第一个参数getter函数，注意watch的第二个参数回调不是被监控的函数 只是一个通知调用的函数，当第一个参数执行就会调用第二个参数回调

## nextTick

- nextTick就是 当我们修改数据，内存中的数据是同步修改，但页面上DOM是异步渲染的。nextTick可以确保在DOM更新之后执行，操作的是最新的DOM。

- nextTick 和 生命周期的更新阶段类似
- 底层实现 支持Promise就用Promise实现 不支持就用setTimeout 等其他方式
- nextTick 就是 当我们修改数据，内存中的数据是同步修改的，
- 但 页面上DOM是异步渲染的 nextTick 可以确保在 DOM更新之后执行，操作的是最新的 DOM。

当我们修改响应式数据之后 希望在渲染之后执行一些操作。这些操作就放到nextTick里面， 比如拿最新的DOM

问题：Vue的$nextTick 是如何实现的
当调用this.$nextTick(callback)时，会将callback函数存储在一个队列中，以便稍后执行。
检查当前是否正在进行DOM更新周期。如果是，它会将 callback 函数推到一个专门用于在更新周期结束后执行的队列中。
如果当前不在 DOM 更新周期中，Vue.js 会使用 JavaScript 的 Promise 或者 MutationObserver，具体取
决于浏览器的支持情况，来创建一个微任务(microtask)。

微任务是JavaScript引擎在执行栈清空后立即执行的任务。因此， callback函数会在下一个微任务中被执
行，这就确保了它在下一次DOM更新周期之前执行。

一旦当前的执行栈清空，JavaScript引擎就会检查并执行微任务队列中的任务，其中包括 $nextTick 的回调函数。

## 问题：data为什么是函数?

因为组件是用来复用的，且JS里对象是引用关系，如果组件中data是一个对象，那么这样作用域没有隔离，子组件
中的data属性值会相互影响，如果组件中data 选项是一个函数，那么每个实例可以维护一份被返回对象的独立的拷
贝，组件实例之间的data 属性值不会互相影响；而 new Vue的实例，是不会被复用的，因此不存在引用对象的问题

## 问题：为什么computed不支持异步？

这个是vue设计层面决定的，computed的定义是，“依赖值改变computed值就会改变”，所以这里必须是同步的，
否则就可能“依赖值改变但computed值未改变了”，一旦computed支持异步，computed就违背定义了，会变得不
稳定。相反，watch的定义是，“监控的数据改变后，它做某件事”，那watch在监听变化后，做同步异步都可以，
并不违背定义。

## ref和ractive区别

175.问题：vue3区分ref和reactive的原因
模板解包：基础数据类型(如数字、字符串、布尔值)不是对象，因此无法直接被Proxy拦截。Proxy可以
拦截对象级别的操作，如属性访问、赋值、枚举等。使用ref创建的响应式引用在Vue模板中被自动解包。这
意味着当你在模板中使用ref创建的变量时，可以直接使用而不需要每次都通过 .value 访问。如果使用
Proxy 来处理基础类型，这种自动解包可能就无法实现，从而增加了模板中的代码复杂性。
047GL 2. API可读性：Vue 3提供了re和reactive 两种方式来创建响应式数据，旨在提供一个统一和一致的API。
ref 主要用于基础数据类型和单个值，而reactive用于对象和数组。这种区分使得Vue 3的响应式系统在
概念上更容易理解和使用。
47GD
3047GL 3. 内存性能考虑：虽然这可能不是主要因素，但使用Proxy可能会比使用简单的 getter 和 setter占用更多内存资
源，尤其是在处理大量数据时。考虑到基础数据类型的简单性，使用更轻量级的解决方案(如getter和 setter)
可能是一个更有效的选择。
047GD
Vue 3在处理基础数据类型时选择使用ref和getter/setter 是基于对效率、简洁性、API设计和开发者体验的综合
考虑。这种方法为不同类型的数据提供了适当的响应式解决方案，同时保持了框架的整体一致性和易用性。

## proxy和definePerperty区别

Object.defineProperty 只能对已经存在的属性进行劫持，无法拦截新增的属性和删除的
在 Vue 2.x中，当你添加或删除属性时，需要使用特定的方法(Vue.set和Vue.delete)来通知 Vue响应式
系统进行更新。这种限制增加了开发的复杂性。

Object.defineProperty 的劫持是基于属性级别的，也就是说每个属性都需要被劫持。这对于大规模的对象
或数组来说，会导致性能下降。因为每个属性都需要添加劫持逻辑，这会增加内存消耗和初始化时间。

Proxy是ES6中引入的元编程特性，可以对整个对象进行拦截和代理。Proxy可以拦截对象的读取、赋值、删除等操作

## delete 和 Vue.delete 区别

delete 删除数组 没有响应式 使用 Vue.delete 具有响应式。
Vue.delete(arr, 1)
delete arr[1]

## =============================================

## 组件生命周期

1. vue生命周期是 4个阶段 8个钩子。

2. 创建前后 beforeCrate 和 created
   创建前 可以拿到this。但拿不到this上的数据。
   创建后 可以拿到this上的数据，但拿不到DOM

3. 挂载前后 beforeMount mounted
   挂载前 模版已经编译 但没有挂载，还是拿不到dom
   挂载后 可以拿到dom

4. 更新前后 beforeUpdate updated
   更新前 修改数据，内存中是同步修改，页面上dom还没更新
   更新后 内存中数据和 页面上dom数据 一致。

5. 销毁前后 beforeDestroy destroyed
   销毁之前 所有数据和事件都是可用的，一般用于销毁定时器和事件
   销毁之后 所有东西都没了

v2v3区别

1. 选项式钩子改名：为了更好的语义话，销毁和挂载相对应， beforeDestroy 改为 beforeUnmount。destroyed 改为 unmounted
1. 新增 setup钩子： 在beforeCreate之前 新增 setup 而且setup是没有this的
1. 组合式钩子 取消了 创建阶段前后钩子 其他都加了on前缀

## 父子生命周期执行顺序

○ 首先create mount update destroy 4个阶段顺序是不变的 ， 子组件的4个阶段插在 父组件的 beforeMount和mounted之间。

v-if 可以控制 子组件的初始化时机

问题：Vue的父组件和子组件生命周期钩子函数执行顺序?
加载渲染过程：父 beforeCreate -> 父 created -> 父 beforeMount ->子 beforeCreate -> 子 created -> 子
beforeMount -> 子mounted -> 父 mounted
子组件更新过程：父 beforeUpdate -> 子 beforeUpdate ->子 updated -> 父 updated
父组件更新过程：父 beforeUpdate->父 updated
销毁过程：父 beforeDestroy ->子 beforeDestroy ->子 destroyed -> 父 destroyed

## created 和 mounted 区别

## 组件通信

父子
跨代 透传 v-bind=attrs provide/inject
全局 store

v-bind传属性， props接收
v-on传事件，emit调用事件
v-slot传插槽 slot接收
通过模版引用ref + defineExpose 调用子组件方法

attrs 与listeners或者Provide与Inject

## v-bind props

## v-on emit

## slot插槽

## 透传

v-bind="attrs"

v-bind=$attrs
$attrs / $listeners

defineOptions({
inheritAttrs: false // 禁用 Attributes 继承
})

设定 inheritAttrs: false 和使用 v-bind="$attrs" 来实现

v-bind="$attrs"

const attrs = useAttrs()

## 插槽

给 slot标签传 v-bind 则是 在 template上 #名字="scoped接收"

- 插槽 传 `<template #default="scopted"> 接收 <slot> 和 $slot`
  接收插槽
  <slot name="default" :xx1="xx">默认内容</slot>
  $slots

传递插槽
<template #['default']="scoped"></template>

// 通过 插槽 给子组件传 一段dom结构 传递插槽 本质就是传递一个回调函数
<my-div>
<template v-slot:default="scope">我是dom结构,我收到的参数{{scope}}</template>
<template v-slot:hello="scope">我是dom结构,我收到的参数{{scope}}</template>
</my-div>
// 子组件用 <slot name="default" :params="p"></slot> 接收

## 依赖注入 provide inject

provide 是提供依赖， inject 是注入并接收依赖。应用场景 可以封装 隔代的父子组件

```js
provide(/* key */ 'message', /* value */ 'hello!');
const message = inject(locationSymbol, '这是默认值'); // 第二个参数是默认值
// 第三个参数传true 表示 默认值是 第二个函数的返回值 而不是函数本身
const message = inject(locationSymbol, () => new ExpensiveClass(), true);
```

## 单向数据流

单向数据流: 父组件 传递 props数据 子组件自动更新视图

- https://cn.vuejs.org/guide/components/props.html#one-way-data-flow
- vue是遵循单向数据流的
- 当给 一个组件 传递一个 列表数组 组件内部是没资格修改数据的 只能告诉外面 用户点击了某一项
- 外面函数 收到点击的项 然后修改这个列表数组 然后组件内部根据最新的列表数组进行渲染 得到效果是 点击项已经是选中状态
  单向数据流
  双向数据绑定
  单向数据流：数据只能父→子，修改必须子→父（通过事件）
  双向数据绑定：（如 `v-model`）：本质上是单向数据流 + 事件监听的语法糖，并不是真正打破了单向数据流

## 模板引用ref

useTemplateRef 和 ref 和 defineExpose vm.expose = {};

- https://cn.vuejs.org/guide/essentials/template-refs.html#template-refs

- useTemplateRef v3.5
- ref

```javascript
ref属性 传值方式。

1 直接传字符串
2 传函数 <div :ref="(el) =>  getDomRef(el, col)"  >

useTemplateRef()

<div :ref="(el) =>  getDomRef(el, col)"  >

const refs = ref({});
function getDomRef(el, col) {
  if (el) {
      refs.value[`ref-${col.id }`] = el
  }
}


    const inpRef = ref({});
    // columns.forEach(item => {
    //   const refName = `inpRef-${item.id}`;
    //   // inpRef.value[refName] = useTemplateRef(refName)
    //   inpRef.value[refName] = ref(refName)
    // })
```

```js
// defineExport({}); // 把传递的对象 挂载 当前组件实例的某个属性上   defineExport({}) 等价于 vm.exposed = {};
const vm = getCurrentInstance();
vm.exposed = {}; // 等价于 defineExport({});
```

```vue
<script setup lang="ts">
import { getCurrentInstance } from 'vue';

const vm = getCurrentInstance() || { exposed: null };
const props = defineProps({
  list: {
    type: Array,
    default: () => [],
  },
});
// defineExpose({
//     getList: () => props.list
// })
vm.exposed = {
  getList: () => props.list,
};
</script>
<template>
  <div>{{ JSON.stringify(props.list) }}</div>
</template>
```

## ==================

## ======================================================

## 组件相关

## 递归组件

动态组件
递归组件文件名叫 XXX.vue，模板里可以直接写 XXX组件 调用自己。
命名空间组件：import * as Form from './form-components' 后，可以用 <Form.Input> 这种点号写法。

## 命名空间组件

核心语法是 import * as 命名空间 from '模块路径'，然后在模板中用 <命名空间.组件名> 调用。

`命名空间组件是 Vue 3 <script setup> 中的一种组件引用方式：用带点号的标签（如 <Form.Input>）来引用一个对象属性上挂载的组件。它解决的核心问题是当从同一个模块导入多个关联组件时，避免逐个导入和命名冲突。`
根据 Vue 官方文档和社区实践，命名空间组件主要在以下场景中有价值：

组件分类聚合：把表单系列、弹窗系列等关联组件归到同一命名空间下，代码结构更清晰。

减少导入冗余：需要一组关联组件时，一句 import * as Form 就能拿到全部，不用逐个写 import。

避免命名冲突：项目中存在同名组件时（如表单的 Input 和搜索的 Input），用 Form.Input 和 Search.Input 区分。

组件库封装：第三方组件库常用这种方式组织同品类组件，方便按需使用。

一个需要注意的点
命名空间组件和插槽（Slot）没有直接绑定关系。<Form.Input> 里嵌套 <Form.Label> 只是利用了 Input 组件的默认插槽来分发内容，这和普通组件使用插槽的逻辑完全一致。命名空间只负责“怎么引用组件”，插槽负责“组件内容怎么分发”，两者是正交的。

## 高阶组件

（可用hooks替换 vue2用高阶组件 vue3用hooks）

## 函数式组件

## KeepAlive组件

## Teleport组件

Teleport：把 DOM 渲染到组件树之外（弹窗、Toast）

## Suspense组件

Suspense：异步组件加载的占位与错误处理

## 异步组件

## component动态组件

## 容器组件 展示组件

## KeepAlive组件

是什么：KeepAlive可以在动态切换组件时，缓存不显示的组件实例。
输入框内容没有丢失

通过 include / exclude 做 条件缓存

onActivated / activated：

onDeactivated / deactivated

activated deactivated
// 路由组件激活时触发 具体应用场景不详
activated(){}
// 路由组件 失活时触发 具体应用场景不详
deactivated(){}

应用场景 标签页

## 异步组件 defineAsyncComponent

- 异步组件
  - 是什么
    - 异步组件就是异步加载的组件
  - 应用场景
    - 初始化不需要显示的组件 可以用异步组件优化 当用户需要看的时候 才加载
    - 路由懒加载 也是异步组件实现的
  - 好处
    - 提高用户体验，加快页面的载入速度，同时减少初始加载时的资源消耗。

## 动态组件 component

动态组件 component

> component 组件 动态组件本质就是把组件当成一个变量去使用
> 应用场景有很多 比如同一个dom位置 需要根据条件展示不同的组件
> 比如弹窗内容 弹窗是同一个 但是内容不同 内容就用动态组件

动态组件： 运用场景 当多个组件需要切换展示在同一组件中时 用 `<compoent :is="组件名"></compoent>` 传is为组件名 组件名是变量 可以动态
如下所示 Patients Students ReadTeacher 等组件 需要展示在 conponent组件  
类似于 router-view 多个子组件需要根据条件展示在 父组件的router-view的地方

动态组件 把组件当成一个变量去使用
动态路由 把路由 路径 当成一个变量去使用
动态属性 把属性名 :[xx]="xx" 当成一个变量去使用

```javascript
// 1 引入一个vue组件
  import AaaBbb from '路径'
// 2 在配置项中 注册组件
  components: { AaaBbb }
// 3 在template模板中 用-横杠 使用组件标签  可以使用动态组件 is是传递一个组件名变量 一般是引入多个组件 可以动态传递组件名实现动态组件渲染
  <aaa-bbb /> || <aaa-bbb></aaa-bbb> || <component :is="'AaaBbb'"/>
```

动态组件： 运用场景 当多个组件需要切换展示在同一组件中时 用 `<compoent :is="组件名"></compoent>` 传is为组件名 组件名是变量 可以动态  
如下所示 Patients Students ReadTeacher 等组件 需要展示在 conponent组件  
类似于 router-view 多个子组件需要根据条件展示在 父组件的router-view的地方

## KeepAlive组件

是什么 用来缓存切换隐藏的组件实例
好处
缺点
应用场景 Tab栏切换等

## keep-alive生命周期钩子

activated deactivated 激活和失活 触发
mounted unmounted 只有首次挂载和彻底销毁时触发

## keep-alive的include属性

include是白名单 只有匹配的组件会被缓存（支持字符串、正则、数组）：表示哪些组件会被缓存

  <KeepAlive :include="['ComponentA', 'ComponentB']">

## KeepAlive 的exclude属性

include是黑名单 匹配的组件**不会**被缓存：

## KeepAlive 动态设置 include/exclude

```js
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()

// 默认只缓存列表页
const cachedComponents = ref(['ListPage'])

watch(
  () => route.fullPath,
  () => {
    const { name, meta } = route
    if (meta.keepAlive && name && !cachedComponents.value.includes(name)) {
      cachedComponents.value.push(name)
    }
  },
  { immediate: true }
)


比如场景：当前列表页 跳转详情页 再回来 需要keep-alive，当前列表页 跳转 不是详情页 回来 不需要keep-alive
，因为跳转的目标是后端动态配置的。
也就是说 需要动态设置 include

从详情页返回退出
```

## KeepAlive max属性

max属性是 限制最多缓存多少个组件实例，超出时会**自动淘汰最久未访问的**（LRU 策略）：

好处：避免缓存过多导致内存溢出

  <!-- 最多缓存 5 个组件 -->
  <KeepAlive :max="5">

## ======================================================

## v-model指令

## ======================================================

## watch 和 computed 区别

## watch 和 watchEffect 区别

## ref 和 reactive 区别

## toRef / toRefs

## nextTick

## 数据双向绑定

## 模版编译原理

## 运行时 编译时

## 虚拟DOM

## diff算法

## 单向数据流

## v-if/v-show

## key属性

## 模版引用ref useTemplateRef

## 组件实例对象

this 和 getCurrentIntance

## 组合式函数

## 路由

## store / vuex 和 pinia 区别

## 自定义指令生命周期

created / beforeMount / mounted / beforeUpdate / updated / beforeUnmount / unmounted

指令钩子参数 el / binding / vnode

和组合式函数的分工

## 错误处理

errorCaptured 钩子

app.config.errorHandler

onErrorCaptured 是 用于捕获后代组件错误。比如捕获错误后切换显示降级 UI。

异步组件错误、Suspense 错误

## 性能优化体系

v-once、v-memo

shallowRef / shallowReactive

虚拟列表

defineAsyncComponent 的 loading / error / delay

组件懒加载、路由懒加载

## SSR / Nuxt 相关

renderToString、同构渲染

服务端响应式与客户端 hydration

onServerPrefetch

## 测试

@vue/test-utils

组件测试、组合式函数测试

## Vue 3.4+ / 3.5 新特性

defineModel 稳定

useTemplateRef（你列了）

useId

响应式系统重构（3.4）

onWatcherCleanup（3.5）

useTemplateRef 替代字符串 ref

## 渲染管线全链路

（compile → render → patch）
compile → render → patch → mount → update → unmount

首次挂载 vs 更新 vs 卸载的完整路径

render 函数返回 VNode，patch 对比新旧 VNode

## Scheduler 调度器（异步批量更新的实现）

## EffectScope（组合式函数的生命周期）

effectScope：组合式函数里手动管理 effect 生命周期.
EffectScope（作用域）
effectScope()、onScopeDispose

组合式函数里创建响应式 effect 时的生命周期管理

为什么 watch / computed 在组件外调用需要手动 scope

## MVVM

## Vue设计理念

## diff算法

diff是 对比两个虚拟DOM 实现最小量更新的算法，最复杂的情况是如何对比数组

vue2是采用 头头 尾尾 头尾 尾头 建立key映射表 的顺序来对比。
头头 尾尾 依次比对是处理 更新文本 的情况。
头尾 尾头 交叉比对是处理 移动节点 的情况。
建立key映射表是一个兜底处理，dom会删除重建，性能差

vue3是采用 最长递增子序列 来优化 移动节点，
只需要移动 最长递增子序列 之外的元素，而不是像v2那样移动所有元素，性能大大提升

它们的好处是 都用了 同层比较 都用了key值，v3的好处是 用js的性能换取浏览器渲染dom的性能

● 为什么要按照 头头 尾尾 头尾 尾头 的顺序比对？
○ 照时间复杂度递增来排序的 ， 为了优先处理 最常见的更新场景
● 建立旧数组key映射表 具体是怎样的?
○ { key: 下标， ... }
○ 一个 map 对象，key 是旧数组的 key 值，value 是对应的下标
○ 新数组的 key 在映射表里面找 找不到就创建 找到就移动。
○ 这个循环查找 性能就不好 v3 用最长递增子系列 进行优化了
● 最长递增子系列是怎么做的？
● 如何判断 dom 没有更新？
○ 打开 F12 把 dom 的文本进行修改 ，然后在点击更新
○ 修改后没有变说明 dom 是复用的 没有更新。
● 如何判断是同一个虚拟节点
○ 标签名 相同 且 key值相同
● 如何移动真实dom？ 插入一个已经存在的节点 就会移动
● 数组越界访问是 undefined
● 生成数组细节
○ 数组长度
■ 是新数组剩余项的个数
○ 数组项
■ 初始值是0 表示创建DOM
■ 会根据旧数组项的key 在新数组里面对应的索引+1
■ 新数组里面找不到 旧数组项就应该删除
● v3 时间复杂度 增加了 n * log n
○ v3的最长递增子序列的时间复杂度是 O (n * log n)  
○ 单从js来看 复杂度比v2 时间复杂度是O(n) 还高 js性能降低了
○ 但v3的最长递增子序列是 用js性能 换取 浏览器渲染DOM的性能
○ 所以整体来说 v3的性能高于v2

function diff(oldArr, newArr) {
// 两个数组长度不一样 所以需要4个指针
let newStartIndex = 0, oldStartIndex = 0;
let newEndIndex = newArr.length - 1, oldEndIndex = oldArr.length - 1;

    while() {

       /* 头头 - 开始 */
       if(sameNode(oldArr[oldStartIndex], newArr[newStartIndex])) { // 如果是同一个节点
           patch(); // 更新
           ++startIndex;
       }
       /* 头头 - 结束 */

       /* 尾尾 - 开始 */
       else if () {

       }
       /* 尾尾 - 结束 */
    }

}

旧数组项的剩余项(中间部份)
const keyMap = {
旧数组的key: 旧数组的index
}

新数组的剩余项组成的数组 求这个序列的最长递增子序列
const arr = new Array(6).fill(0); // [0,0,0,0,0,0]

最长递增子序列就可以确定 哪些元素不用移动

            ● 成数组细节
              ○ 数组长度
                ■ 是新数组剩余项的个数
              ○ 数组项
                ■ 初始值是0 表示创建DOM
                ■ 会根据旧数组项的key 在新数组里面对应的索引+1
                ■ 新数组里面找不到 旧数组项就应该删除

/*
第一优先级：头头比对、尾尾比对（最快、最理想的情况）

头头（旧前 vs 新前） 和 尾尾（旧后 vs 新后）：

为什么优先？ 因为这两种情况是性能最佳的场景。如果节点相同，意味着它们的位置极有可能根本没有发生变化。

操作成本：只需要进行简单的patchVnode（更新内容）即可，完全不需要进行任何DOM移动操作。只需要移动指针，计算成本极低。

常见场景：在列表的开头或末尾新增/删除一个项时，另一端的项就满足这种比对。

第二优先级：头尾比对、尾头比对（处理移动的常见情况）

头尾（旧前 vs 新后） 和 尾头（旧后 vs 新前）：

为什么其次？ 这两种情况预示着节点发生了跨度的移动。虽然需要移动DOM，但算法依然能通过一次比对就精准定位。

操作成本：需要一次patchVnode和一次insertBefore移动操作。成本比第一种高，但比最后一种低。

常见场景：将一个节点从列表头部移到尾部，或从尾部移到头部。例如 [A, B, C] -> [C, A, B]，第一轮头头（A vs C）不匹配，但尾头（C vs C）匹配，就能发现C从尾部移动到了头部。

最后优先级：暴力查找（最坏情况）

如果以上四种情况全部失败：

这才不得不使用最耗时的方案：拿新前节点的key去旧节点数组中遍历查找。

为什么最后？ 因为它的时间复杂度是O(n)，是成本最高的操作。可能会触发多次查找和移动。

常见场景：列表发生了完全无序的重排，或者中间插入了新项。

// patch 打补丁
function patch(oldVnode, newVnode) {
if(oldVnode.sel === newVnode.sel && oldVnode.key === newVnode.key) {
// 进行diff

     // oldVnode ===  newVnode 什么都不做

     // oldVnode.children && newVnode.children // 最复杂情况

} else {
// 不进行diff对比 直接 删除旧的 创建新的
}
}
*/

## 最长递增子序列

- 最长递增子序列可以保证子序列在原序列中位置是不变的。
  是什么：将复杂问题 拆分为 简单的重叠子问题，通过解决子问题来解决原问题。
  https://www.bilibili.com/video/BV1u8411U7WL 、

最长递增子系列是什么最长递增子序列 可以保证 子序列在原序列中位置是不变的，
子序列不要求是连续的 子串必须是连续的vue3用了 动态规划 二分查找 贪心算法 回溯修正
来求最长递增子序列动态规划
是把一个复杂问题 分解为 多个小问题1.
动态规划(dp)将复杂的问题分解为相同的子问题，
求解子问题后将其存起来根据子问题之间的关系逐步求解二分查找每次都折半查找
查找范围都会缩小一半2.二分查找在一组有序数组中，折半查找，提高查找效率，贪心算法每一步做选择 都选择局部最优解3. 贪心算法也叫贪婪算法，我们朝着一个大的目标前进, 在每一步做选择的时候，始终选择局部最优解回溯修正
为了解决贪心算法带来的问题时间复杂的是 O(n * log n)新建节点新建节点

- 扩展问题

- 什么是子序列 什么是子串？ 子序列不需要连续，子串必须是连续的
- 最长递增子系列
- 是什么
- 最长递增子序列 可以保证 子序列在原序列中位置是不变的， 子序列不要求是连续的 子串必须是连续的
- vue3用了 动态规划 二分查找 贪心算法 回溯修正 来求最长递增子序列
- 动态规划 是把一个复杂问题 分解为 多个小问题

- 1.动态规划(dp)将复杂的问题分解为相同的子问题，求解子问题后将其存起来根据子问题之间的关系逐步求解

- 二分查找每次都折半查找 查找范围都会缩小一半

- 2.二分查找在一组有序数组中，折半查找，提高查找效率，

- 贪心算法每一步做选择 都选择局部最优解

- 3. 贪心算法也叫贪婪算法，我们朝着一个大的目标前进, 在每一步做选择的时候，始终选择局部最优解

- 回溯修正 为了解决贪心算法带来的问题
- 时间复杂的是 O(n * log n)

## 路由相关

## vue-router 路由跳转传参

## 路由模式

路由模式是 hash模式、history模式，
是什么
优缺点
讲应用
如果vue-router使用history模式，部署时要注意什么
hash模式history模式优缺点hash模式的好处是兼容性好 但是不支持微前端项目history的好处是更加美观、但是由于是模拟URL的变化、服务器并没有这个资源，刷新会存在404的问题，我们可以在Nginx上配置一下 找不到就返回 index.html

## 路由懒加载

怎么实现路由懒加载呢？

## route和router

route和router有什么区别？
RouterView

// 只能在vue文件中拿到router对象 js或ts中没有视图拿不到router对象 拿到的是undefined
const router = useRouter();
const route = useRoute();
router.push()
router.replace() // replace跳转 会把新路由替换掉最后一个历史记录 不能用浏览器的后退按钮返回
router.go(-1)
router.back()
router.forward()

## 路由导航守卫

router.beforeEach
router.beforeResolve
router.afterEach
router.addRoute()

route.path // 获取当前路由的路径
route.params // 获取当前路由的params参数
route.query // 获取当前路由的query参数
route.fullPath // 获取当前路由的完整路径
route.matched // 当前路由的匹配到的路由规则

## 路由导航解析流程

```js
// 1 导航被触发。 (用户主动触发 或者 程序触发 )
// 2 在失活的组件里调用 beforeRouteLeave 守卫。
// 3 调用全局的 beforeEach 守卫。
// 4 在重用的组件里调用 beforeRouteUpdate 守卫 (2.2+)。
// 5 在路由配置里调用 beforeEnter。
// 6 解析异步路由组件。
// 7 在被激活的组件里调用 beforeRouteEnter。
// 8 调用全局的 beforeResolve 守卫 (2.5+)。
// 9 导航被确认。
// 10 调用全局的 afterEach 钩子。
// 11 触发 DOM 更新。
// 12 调用 beforeRouteEnter 守卫中传给 next 的回调函数，创建好的组件实例会作为回调函数的参数传入。

//  路由跳转4步曲
// 1 触发路由跳转 (router-link标签 或 router.push | router.replace)
// 2 引起地址变化 (也可以手动修改地址栏) history.pushState()  history.replaceState()
// 3 匹配路由规则 (根据地址栏的地址 匹配路由规则)
// 4 成功跳转页面 (匹配到路由规则后 展示对应的组件) <router-view /> (路由组件) <keep-alive /> (缓存组件)
// 开始执行vue组件的生命周期钩子
// 6 路由传参
```

## 路由传参

1. 路由query参数

2. 路由路径path参数

3. 路由的组件props参数

this.$router.push({
// 可以同时传递 params 和 query 不能用path 只能用name 因为会传递params对象 会对路径有变动
name: 'hello',
params: {
name: hello,
age: 19
},
query: {
name: hello,
age: 19
}
})

路由的路径参数 模板字符串格式 和 params格式 可以一起同时使用吗
路由的路径参数 模板字符串格式 和 params格式 可以一起同时使用吗
router.push({ name: 'user', params: { username: 'eduardo' } })
router.push(`/user/${encodeURIComponent(username)}`)

路由传参指定path跳转 不能和params参数使用 但path可以和query参数使用

路径参数已经占位接收 但不传params参数 url就会出现问题
如何指定params参数可传可不传? path: "/search/:keyword?"

路径参数 如果传递的是空字符串 路径出现问题无法跳转 怎么解决?
用undefined解决 `params: { keyword: '' || undefined }`

## 路由query参数

query参数(放url的?后面) 属于url的 ?后面的参数 /xx/xx?name=zs&age=18 不需要占位 类似于get请求

router的query参数

```js

多组key=value 用&连接 用?开头 直接拼在url上面

// 直接拼在url的?后面 （参数传的少 用这个方便）
this.$router.push({
  path: `/home/login?name=${hello}&age=${19}`
})

// 通过query对象传参 （参数传的多 用这个方便）
this.$router.push({
  path: '/home/login',
  query: {
    name: hello,
    age: 19
  }
})

// 组件内部接收 route的query参数
// const query = this.$route.query
// 一般不要用query传对象 传对象url不好看

```

## 路由路径参数

params参数(放url的路径中) 属于url的 路径 中的一部分 配置路由规则时需要占位 /xx/:自定参数名 类似于post请求

router的params参数.

```js
//  （参数传的少 用这个方便）
this.$router.push({
  // 这里路径可以传递变量 那是因为 定义路由规则时 用了:变量名 占位
  path: `/home/login/${hello}/${19}/index`    // 动态路由 动态路径的意思
})
//  （参数传的多 用这个方便）
this.$router.push({
  name: 'hello',
  params: {
    name: hello, // 即使这里可以指定参数名 这里的key也应该和 路由规则中的占位名一致
    age: 19
  }
})
// 组件内部接收 route的params参数
const params = this.$route.params



# params参数 如果传递的是空字符串 路径出现问题无法跳转 怎么解决?
# 用undefined解决   `params: { keyword: '' || undefined }`
```

## 路由的组件props参数

路由组件能不能传递props数据？ 可以

props参数(放路由规则的props属性中) 属于路由规则的配置项 一般配合路由规则的props属性使用

```js
路由跳转可以传递给组件的props参数
应用场景就是  一个页面被多个路由引用 但是每个路由引用的时候 传递的参数不一样
比如 商品详情页 可以是 易购区 0元区 代理区 保养区 这是组件内部定义 props参数 area: 0123 路由跳转过来 必传area参数
area: 0, //0123
id: 1, //商品id

如果不用props 而传递query参数 然后赋值给data里面 这种做法很low
```

router的props

```js
// 1 给路由规则的 props 属性 传递一个布尔值  会把路由跳转时传递的 params对象 传递到组件的props里面 所以组件的props必须接收一下
{
  path: '/home/login',
  component: Login,
  props: true // 会把接收到 params对象的 键值对 传递到组件的props里面 所以组件的props必须接收一下
}

// 2 给路由规则的 props 属性 传递一个对象   不用 因为 这个对象是死值 一般不用
{
  path: '/home/login',
  component: Login,
  props: { name: 'zs',  age: 18 } // 会把对象里面的键值对 传递到组件的props里面 所以组件的props必须接收一下
}

// 3 给路由规则的 props 属性传递一个函数返回一个对象  可以把query对象的数据传递到组件的props里面
{
  path: '/home/login',
  component: Login,
  // 函数返回一个对象 函数可以接收到$route对象 就可以把$route对象里面的数据传递到组件的props里面  组件的props必须接收一下
  props: ($route) => ({ name: route.query.name, age: route.query.age })
}
```

## 多页面跳转

- 单页面跳转 用 前端路由
- 多页面html跳转 用 window.location

## ============================
