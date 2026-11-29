// 本地镜像：把服务实际对外提供的订阅（/interface.m3u 的真实响应）写到固定路径。
// 取 HTTP 响应而不是自己重算，隐藏分组、排序、别名、台标地址、mhost 拼接全部一致，
// 不用在这里重写一遍 applyConfig 的逻辑。
//
// 触发时机（都是显式调用，不监听文件）：
//   1. 每轮频道更新结束时（utils/updateData.js 的 runUpdate 末尾）
//   2. 后台会改动播放列表的 POST 接口成功返回后（app.js 的 PLAYLIST_MUTATING）
// 两处都只是「叫醒写一次」，内容没变就不落盘。
import { readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { port, pass } from '../config.js'
import { printGreen, printYellow } from './colorOut.js'

const TARGET = process.env.m3uMirrorPath || '/Users/z/Documents/interface.m3u'

let running = false
let mirrorTimer = null

export async function mirrorPlaylist() {
  // 同一时刻只跑一个：更新和配置变更可能前后脚触发
  if (running) return
  running = true
  try {
    const prefix = pass ? `/${pass}` : ''
    const res = await fetch(`http://127.0.0.1:${port}${prefix}/interface.m3u`, {
      headers: { 'user-agent': 'iptv-playlist-mirror' },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const text = await res.text()
    // 半截内容宁可不写：播放器读到会当成完整的列表
    if (!text.startsWith('#EXTM3U') || !text.includes('#EXTINF')) {
      throw new Error('内容不完整')
    }
    try {
      if (readFileSync(TARGET, 'utf-8') === text) return
    } catch {}
    mkdirSync(dirname(TARGET), { recursive: true })
    const tmp = `${TARGET}.tmp-${process.pid}`
    writeFileSync(tmp, text)
    renameSync(tmp, TARGET)
    printGreen(`播放列表已同步到 ${TARGET}：${(text.match(/^#EXTINF/gm) || []).length} 个频道`)
  } catch (error) {
    printYellow(`播放列表同步到 ${TARGET} 失败（不影响服务）: ${error.message}`)
  } finally {
    running = false
  }
}

/**
 * 配置保存后触发一次同步。连续保存（前端常一次连发几个 POST）合并成一次。
 */
export function scheduleMirror(delay = 300) {
  clearTimeout(mirrorTimer)
  mirrorTimer = setTimeout(() => { mirrorPlaylist().catch(() => {}) }, delay)
}
