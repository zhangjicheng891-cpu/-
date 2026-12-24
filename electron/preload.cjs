const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('shenlanDesktop', {
  platform: process.platform,
})
