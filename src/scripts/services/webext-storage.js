chrome.bookmarks?.getTree().then((data) => {
    globalThis.startupBookmarks = data
})

chrome.topSites?.get().then((data) => {
    globalThis.startupTopsites = data
})
