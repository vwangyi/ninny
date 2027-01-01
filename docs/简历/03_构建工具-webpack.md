# 心智模型

## 构建入口出口

入口通过 entry 指定 相对路径
出口通过 output.path 指定 绝对路径

```js
export default {
  entry: './src/app/main.ts',
  output: {
    path: path.resolve(__dirname, './dist'),
  },
};
```

## 路径别名

路径别名是 通过 resolve.alias 把key字符串 映射 为 value绝对路径。比如 @映射src
resolve.extensions是可以省略的后缀数组。

```js
module.exports = {
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
    extensions: ['.vue'],
  },
};
```

## 搭建开发服务器

npm 安装 webpack-dev-server webpack@5 webpack-cli@5
通过 配置脚本 npx webpack serve 启动

```json
// pnpm i webpack-dev-server webpack-cli webpack
npx webpack serve
```

webpack开发服务器 需要安装 webpack-dev-server 通过 npx webpack serve 启动开发服务器。

## HMR/热膜替换

热膜替换是 不用刷新浏览器 把新模块 替换 旧模块
vue-loader react-hot-loader 帮我们实现了js的hmr 热更新

通过 devServer.hot 为true 开启热膜替换

实现原理
webpack 监听文件系统 发生改变重新打包输出到内存中
webpack-dev-server 通过websocket 将新模块的 hash 值发送给浏览器
浏览器接收到hash 按需更新根据不同的hash 更新不同的模块

## 配置html模版

html-webpack-plugin 传一个template绝对路径

## 注入变量到业务代码

webpack.DefinePlugin 负责注入变量到业务代码中。
传一个配置对象，key是注入的变量名，value是注入的变量值，如果是字符串需要用JSON.strtingfly包裹一下。

## -----------------------------------------------------------------------------------------------

## webpack 插件

plugins 用来扩展webapck功能

plugins: [],数组

## webpack loader

loader是用来处理非js文件，把非js文件转为js文件。

## webpack开发服务器打开history路由

通过 devServer.historyApiFallback 为 true

## 处理ts

ts-loader负责把ts编译为js。
fork-ts-checker-webpack-plugin 负责做类型检查。

## 处理vue

vue-loader 负责把vue编译为js。
VueLoaderPlugin 负责把script和style当成js和css处理。

## webpack打包模式

webpack打包模式 指定 mode 为 developement 或 production

## output.publicPath

output.publicPath 资源加载前缀 部署到 根路径 就是 / , 部署到 子路径 就是 /子路径/ ， 默认是 空字符串表示 相对index.html

## webpack的源码映射

通过 devtool 指定为 'source-map'

## babel.config.cjs 如果需要兼容性就用babel

polyfill：pnpm i -D core-js regenerator-runtime

## vue

环境：
pnpm i -S vue
pnpm i -D vue-loader babel-loader

loader：vue-loader babel-loader
plugin: vue-loader.VueLoaderPlugin

## 插件调用

从module.rules 数组里面匹配 test 正则 ，匹配成功就 从use数组里面 从右向左依次调用loader

use.loader是loader名称
use.option是loader参数

## tsconfig.json

环境：pnpm i -D typescript ts-loader fork-ts-checker-webpack-plugin vue-tsc

loader：ts-loader 参数transpileOnly: true 只编译不做检测（快）
插件：fork-ts-checker-webpack-plugin （单独进程做检测 不阻塞构建）

compilerOptions.moduleResolution 为bundler 指定为构建工具打包场景
compilerOptions.noEmit true 不产出js文件 只做类型检测，编译交给ts-loader
compilerOptions.paths 和 路径别名一致
compilerOptions.allowImportingTsExtensions 为true 表示允许导入ts时，写.ts后缀

类型声明文件：全局变量

- .vue 文件类型检查：vue-tsc，`pnpm type-check`

## webpack代码分割

optimization.splitChunks

## webpack代码压缩

optimization.minimize: true,
optimization.minimizer

## treeshaking

optimization.usedExports 为true

应该具名导入 而不是 整体导入

## -------------------------------------

##

开发服务器就是 开发环境下本地启动服务，需要下载webpack-dev-server webpack-cli webpack库
通过 npx webpack serve 启动
通过 devServer 有默认值 是可选配置

通过 devServer.proxy 设置代理服务器 解决跨域问题
通过 devServer.historyApiFallback为true 设置history路由
通过 devServer.hot 为true开启 hmr热膜替换

## HMR原理 热膜替换

hmr是什么

- devServer 监控能力 用webpack-dev-middleware 中间件实现 监控业务文件是否修改
- devServer 通知能力 用webpack-hot-middleware 中间件实现 通知页面重新请求最新的资源
- 内存：不会物理输出到磁盘 而是在内存中（更新内存 比 更新磁盘更快）

## 跨域问题

1. webpack5配置 devServer.proxy 数组 ,比如包含 /api开头的请求都走代理

## SourceMap 源码映射

通过devtool配置，devtool: 'eval-cheap-module-source-map',
缺点是对构建速度有一定影响 生产环境注意安全泄漏一般上传异常监控服务器
好处是 快速定位源码错误的行列信息。

## 代码分割

通过 pnpm add -D webpack-bundle-analyzer 查看 最大的包 然后 采用 CDN 分包等

- 是什么
- 代码分割是 把js拆分成多个文件实现按需加载。而不是一次性加载所有js。

- 好处是
- 减少首屏加载时间，比如 不能在入口文件一次性引入antd，而是用到某个组件再按需引入。
- 按需加载，当用户点击后才加载 通过 调用import()函数
- 缓存第三方库基建代码 比如 vue antd组件库，业务代码会变动，基建代码不会变动。

- 减少重复代码
- 利用浏览器缓存

- 多入口 entry: {}
- 单入口 splitChunks
- 动态导入 {异步导入、import()}

代码分割的使用场景
路由懒加载：SPA 中每个路由对应一个 chunk。
第三方库分离：把 React、Vue、ECharts 等单独打包。
异步组件：比如弹窗、图表等非首屏组件。
公共模块抽取：多个页面共用的工具函数、组件

总结：
Webpack 代码分割就是把代码拆成多个文件，实现按需加载。主要通过三种方式：多入口配置、SplitChunksPlugin 抽取公共代码、动态 import() 语法。它的核心目的是优化首屏性能、提高缓存利用率。实际项目中，我通常会用动态 import 做路由懒加载，再用 splitChunks 把 node_modules 里的第三方库拆成 vendor 包。

分割策略是什么

代码分割的核心目的是优化首屏加载速度和利用浏览器缓存，避免把所有代码打成一个巨大的 bundle。Webpack5 主要通过以下几种方式实现：

1多入口 entry：手动拆分多个入口文件。
2动态导入 import()：按需加载，Webpack 自动分割成独立 chunk。
3SplitChunksPlugin：提取公共依赖，避免重复打包。
4runtimeChunk：分离 Webpack runtime，利于长期缓存。
5预获取/预加载：通过魔法注释控制加载优先级。
6输出文件名使用 contenthash：配合缓存。

文件名使用 contenthash，合理使用浏览器缓存，当文件名改变才重新请求文件，

chunks: 'async'默认异步 和 import 那么设置同步 还可以用import吗

Webpack5 代码分割通过多入口、动态 import()、SplitChunksPlugin、runtimeChunk 和魔法注释等手段，将代码拆分成多个 chunk，按需加载或并行加载，配合 contenthash 和缓存策略，达到优化首屏速度和利用缓存的目的。核心是 optimization.splitChunks 的 cacheGroups 配置。

把 node_modules 单独分 是因为 第三方库 很少升级很少改动 每次发布大量是业务代码 node_modules可以缓存

## 代码压缩

压缩js： 用terser-webpack-plugin插件 '...'表示默认的terser-webpack-plugin
压缩css： 用css-minimizer-webpack-plugin插件
压缩图片：image-minimizer-webpack-plugin

压缩js和css和图片 在optimization.minimizer数组 里面调用插件
用MiniCssExtractPlugin.loader 来提取单独css文件

代码压缩通过optimization.minimize 来控制是否打开压缩

Webpack5 通过 optimization.minimize 和 optimization.minimizer 统一管理压缩：生产模式默认用 TerserPlugin 压缩 JS，CSS 需额外加 CssMinimizerPlugin，HTML 用 HtmlWebpackPlugin 的 minify，其他资源用对应插件。压缩在 processAssets 阶段对最终产物进行，支持并行和缓存，开发环境一般关闭。

gzip压缩 好处是传输效率提升 缺点是 服务器和浏览器 压缩和解压都需要时间，webpack预压缩可以减少服务器压缩时间 浏览器仍然需要解压时间

## hash chunkhash contenthash 有什么区别

文件哈希

当文件内容一变，文件名的哈希就跟着变，浏览器就需要重新请求整个文件，
而 对于 第三方库 不会经常升级修改，用户浏览器不会频繁请求第三方库的代码

## treeShaking是什么

treeShaking是树摇优化，通过移除没有使用的代码 来减少代码体积。
webpack5中 通过设置optimization.usedExports 为true 来开启树摇优化，true也是默认值。

通过esm来判断有没有使用。

## babal是什么

babel-loader

## webpack是什么

webpack时基于Nodejs的构建工具 像一个编译器，把开发时态的业务代码 编译为 运行时态的产物代码，最终可以让浏览器直接运行。

产物代码 既没有 esm 也没有commonjs 而是一个普通函数

安装 webpack和webpack-cli，虽然是cli命令 仍然推荐局部安装 npm i -D webpack webpack-cli 得到 webpack命令行命令

dev: "webpack --mode dev"
build: "webpack --mode prod"

webpack处理了 比如 模块化兼容性 ，比如 commonjs 导出 用 esm导入 可以直接用
因为 webpack会处理兼容性，但是建议业务项目中统一用一种esm

webpack是一个静态资源打包工具，

## webpack原理

## webpack打包构建流程

大概有3个阶段：初始阶段、编译阶段、输出阶段。
■ 初始阶段
● 通过启动命令 执行 webpack配置文件 创建一个编译器对象
■ 编译阶段
● 从入口文件开始，递归分析所有依赖模块。把项目中的业务文件 通过 loader 编译为 浏览器可识别的文件。
■ 输出阶段
● 把编译后模块 组合成 chunk 把chunk 转化为 bundle ，输出到文件系统中。

1. 初始化参数：从配置⽂件和 Shell 语句中读取与合并参数，得出最终的参数；
2. 开始编译：⽤上⼀步得到的参数初始化 Compiler 对象，加载所有配置的插件，执⾏对象的 run ⽅法开始执⾏编译；
3. 确定⼊⼝：根据配置中的 entry 找出所有的⼊⼝⽂件；
4. 编译模块：从⼊⼝⽂件出发，调⽤所有配置的 Loader 对模块进⾏翻译，再找出该模块依赖的模块，再递归本步骤直到所有⼊⼝依赖的⽂件都经过了本步骤的处理；
5. 完成模块编译：在经过第4步使⽤ Loader 翻译完所有模块后，得到了每个模块被翻译后的最终内容以及它们之间的依赖关系；
6. 输出资源：根据⼊⼝和模块之间的依赖关系，组装成⼀个个包含多个模块的 Chunk，再把每个 Chunk 转换成⼀个单独的⽂件加⼊到输出列表，这步是可以修改输出内容的最后机会；
7. 输出完成：在确定好输出内容后，根据配置确定输出的路径和⽂件名，把⽂件内容写⼊到⽂件系统。
   在以上过程中，Webpack 会在特定的时间点⼴播出特定的事件，插件在监听到感兴趣的事件后会执⾏特定的逻辑，并且插件可以调⽤ Webpack 提供的 API 改变 Webpack 的运⾏结果。

## bundle、chunk、module是什么

- webpack输出的产物文件就是bundle。
- 静态资源就是 html css js 图片 视频 字体 等等资源文件

## 问：打包需要足够的硬盘空间

打包需要充足的硬盘空间 如果没有充足的硬盘空间 会导致打出的包缺少东西 报 Object(...) not a function

体现是 直接启动源码是可以的 打包出来就少东西 因为直接启动源码不需要硬盘只需要内存

打包出出来是 在内存中 写入到硬盘上

## webpack做了什么

1. 兼容模块化
2.

## webpack编译原理

1. 初始化参数。执行 npm run dev 执行 webpack配置文件 导出一个最终配置对象
2. 编译阶段。创建编译器

3. 读取源码字符串
4. 处理loader数组： 通过modules.rules数组
5. 生成AST抽象语法树：进行 词法分析 语法分析 语义分析 形成AST抽象语法树
6. 保存到依赖树中
7. 替换依赖函数
8. 保存转换后的模块代码

- module 模块：webpack中每个文件就是一个模块
- chunk：多个模块组成一个chunk
- bundle：最终输出的产物文件
- hash算法：是 将任意长度字符串 转换为 固定长度的字符串, 比如 sha256、md4、md5。
- hash值：

## AST抽象语法树

多页面 每个页面 一个js：合适 每个页面之间差异大 没有重复代码

多页面 每个页面 多个js

单页面应用。 整个应用只有一个js

抽象语法树是什么
词法分析是什么
语法分析是什么

##

## loader是什么

1. loader本质是一个函数，把源码字符串转为另一个源码字符串。
   loader好处是可以修改源码
   loader是 commonjs （虽然node支持esm 但还是用commonjs） webpack推荐commonjs

css文件内容是 字符串
png文件内容是 图片二进制

调用loader函数是 通过配置 module.rules 配置一个对象数组 object[]

test字段为 匹配的正则表达式
use.loader loader名称
use.options 参数
多个loader use就传一个对象数组

loader内部通过this.getOptions()获取参数

应用场景是：解析非js资源时 需要用loader来转换 比如 css png ts vue 等需要对应的loader

按照正常逻辑 用esm 导入一个 非js模块时 模块内部没有esm导出 应该报错 没有报错就是因为loader处理为js了

## plugin是什么

plugin本质是带有apply方法的class ，apply方法可以接收到compiler对象

```js
module.exports = class MyPlugin {
  apply(compiler) {
    compiler.hooks.done.tap(name, function (compilation) {});
    compiler.hooks.done.tapPromise(name, async function (compilation) {});
  }
};
```

## webpack性能优化

1. 打包构建时间性能 （开发阶段需要频繁构建 生产环境只构建一次） 【打包时间】
   1.1 限制loader匹配范围 include或exclude
   1.2 loader开启多线程 thread-loader
   1.3 缓存loader结果 cache-loader
   1.4 hmr 热替换

2. 网络传输时间性能：（从服务器到浏览器的传输时间。请求次数越少越好 代码体积越少越好、缓存越多越好）【传输时间】
   代码分割、代码压缩、treeShaking、gzip压缩算法、懒加载、缓存后减少请求次数

- 按需引入 而不是 全量引入。 import()
- CDN

3. 代码运行时间性能 【渲染时间】 （和写代码有关）

## 水合

水合就是把 js逻辑 注入到 静态html上，让html活过来。水合失败就是 注入js失败

## bundle 是什么

##

你列出的清单已经覆盖了 webpack 日常配置的大部分高频项。在此基础上，还需要重点补足的是**构建流程的底层阶段、chunk/bundle 的层级关系、缓存策略、以及插件机制**。这些是理解 webpack 行为边界和排查问题的关键。

### 需要补充掌握的核心概念

**1. Module / Chunk / Bundle 的层级关系**

你提到了 bundle，但还需要把三者串起来理解。Module 是开发中的每个独立文件；Chunk 是编译阶段根据入口和分割规则生成的中间代码块；Bundle 是最终输出的文件。一个 Chunk 可能对应多个 Bundle，多个 Chunk 也可能合并为一个 Bundle，不是 1:1 关系。理解这个层级，才能推演 `splitChunks` 配置后产物会怎么变。

**2. 构建流程的两个核心阶段：make 与 seal**

webpack 的构建生命周期中，绝大部分工作集中在两个阶段：

- **`make` 阶段**：从入口出发，解析依赖、运行 loader、构建模块图。`finishModules` 钩子触发时，完整的模块图才存在。
- **`seal` 阶段**：把模块图转化为输出。模块被分配到 chunk，chunk 图被优化，id 和 hash 被分配，代码生成后才产生 asset。

这解释了为什么“修改产物”的逻辑要挂在 `processAssets` 钩子而不是 `emit` 钩子——`emit` 运行时 compilation 已经封存了。

**3. 长效缓存与 contenthash**

你列了代码压缩和代码分割，但缓存策略是生产构建的另一半。核心做法是：`output.filename` 使用 `[contenthash]`，配合 `optimization.runtimeChunk: 'single'` 把运行时代码单独抽离，再用 `splitChunks` 把第三方库拆到 `vendors` chunk。这样内容不变的文件名不变，浏览器可以长期缓存；内容变化的文件 hash 变化，强制更新。`moduleIds` 在 production 模式下默认是 `deterministic`，保证 module id 跨构建稳定，避免 vendor chunk 因为 id 变动而失效。

**4. 插件机制与 Tapable 钩子**

你列了 plugin 插件，但需要进一步理解 plugin 是怎么“介入”构建的。webpack 内部基于 Tapable 事件流，plugin 通过 `compiler.hooks` 和 `compilation.hooks` 注册回调，在特定阶段执行。比如 `HtmlWebpackPlugin` 挂在 emit 相关钩子生成 HTML，`MiniCssExtractPlugin` 挂在 processAssets 阶段抽离 CSS。知道这个机制，才能判断一个需求该用 loader 还是 plugin：**loader 管“文件内容转换”，plugin 管“构建流程干预”**。

**5. 模块联邦 （Module Federation）**

这是 webpack 5 引入的微前端方案，多个独立构建可以互相暴露和消费模块，共享依赖而不重复打包。如果项目涉及多团队协作或微前端架构，这是需要单独掌握的一块。

### 你清单中已有但建议加深理解的点

- **tree-shaking**：需要知道生效前提是 ES Module 静态语法，且 `package.json` 的 `sideEffects` 声明不能盲目写 `false`，否则有副作用的模块（CSS、polyfill）可能被误删。
- **HMR**：理解它替换的是模块，但状态能否保留取决于模块边界和框架实现，不是所有模块都能无损热替换。
- **loader 执行顺序**：CSS 相关 loader 的顺序不是随意的，`style-loader` / `MiniCssExtractPlugin.loader` 在最前，`css-loader` 处理 `@import` 和 `url()`，`postcss-loader` 做转换，`sass-loader` 编译预处理器。

### 一句话锚点

你已有的清单是“配置项”，补上 **make/seal 阶段、chunk 层级、contenthash 缓存、Tapable 插件机制** 这四块，才算把 webpack 的“运行逻辑”补齐了。配置项会忘，但这四块能帮你推演“改了这个配置，构建过程会发生什么”。
