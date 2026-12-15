# DatetimePicker 初次打开的回归用例

针对 AntmJS/vantui#802 的辅助复现。此目录仅在单独的验证分支中提供，组件补丁不引入以下开发依赖。

在本目录用 Node.js 20 或更高版本运行。默认读取上两级的 vantui 源码，亦可传入另一份仓库根目录。仅针对自己信任的本地源码运行。

```sh
npm install --ignore-scripts --no-fund --no-audit
TZ=Asia/Shanghai node check.cjs
TZ=America/Los_Angeles node check.cjs
# 可选，传入修复前的 checkout 作对照
TZ=Asia/Shanghai node check.cjs /path/to/baseline/vantui
```

测试挂载仓库中的 DatetimePicker、Picker 和 PickerColumn，用 React 的测试渲染器点击内容、确认和取消。含闰日、空值、时间戳 0、日期对象、上下界、相同毫秒初始化和快速更换日期。每行输出列数、显示文本与实际滚轮选值。报错或断言失败时进程以非零状态退出。

View、Popup、Icon、Loading 为占位组件，nextTick 用微任务模拟。单独代入 range 以免加载不相干的设备 API。未覆盖微信开发者工具或真机的动画、触摸和原生事件顺序。测例用 AI 辅助开发。
