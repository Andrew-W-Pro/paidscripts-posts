// Default settings, dictionaries and templates. Everything here is editable in
// the Settings tab and saved to settings.json in the app's user-data folder.
window.AIR = window.AIR || {};
(function (AIR) {
  // ---------------------------------------------------------------------------
  // Source sites. idPattern runs against the file name without extension;
  // capture group 1 is the post ID. folderHints match any folder in the path
  // (your downloader saves per-site subfolders, so this breaks ties between
  // the numeric IDs of Rule34.xyz and Hanime1).
  // ---------------------------------------------------------------------------
  const SITES = [
    {
      id: 'sankaku', name: 'Sankaku Complex', host: 'chan.sankakucomplex.com', enabled: true, priority: 10,
      urlTemplate: 'https://chan.sankakucomplex.com/en/posts/{id}',
      idPattern: '^(?=[A-Za-z0-9]*[A-Za-z])([A-Za-z0-9]{8,16})$',
      folderHints: ['sankaku'], extractor: 'sankaku', defaultEsTags: [],
      // alternate-source search: {tags} = booru tags joined by +, {q} = words
      searchUrl: 'https://chan.sankakucomplex.com/en/posts?tags={tags}+animated', searchKind: 'tags', postPattern: '/posts/(?!show)([A-Za-z0-9]{8,16})(?:[/?#]|$)'
    },
    {
      id: 'rule34xyz', name: 'Rule34.xyz', host: 'rule34.xyz', enabled: true, priority: 6,
      urlTemplate: 'https://rule34.xyz/post/{id}',
      apiUrlTemplate: 'https://rule34.xyz/api/v2/post/{id}', fetchMethod: 'api',
      idPattern: '^(\\d{7,9})$',
      folderHints: ['rule34', 'r34'], extractor: 'rule34xyz', defaultEsTags: [],
      searchUrl: 'https://rule34.xyz/{tags1}', searchKind: 'tags', postPattern: 'rule34\\.xyz/post/(\\d+)'
    },
    {
      // R-34.xyz: same kind of site as Rule34.xyz (post/{id} pages), read the same way.
      // A data request is tried first; if it isn't there, the page is read instead.
      id: 'r34xyz', name: 'R-34.xyz', host: 'r-34.xyz', enabled: true, priority: 5,
      urlTemplate: 'https://r-34.xyz/post/{id}',
      apiUrlTemplate: 'https://r-34.xyz/api/v2/post/{id}', fetchMethod: 'api',
      idPattern: '^(\\d{6,9})$',
      folderHints: ['r-34', 'r-34.xyz', 'r34xyz'], extractor: 'rule34xyz', defaultEsTags: [],
      searchUrl: 'https://r-34.xyz/{tags1}', searchKind: 'tags', postPattern: 'r-34\\.xyz/post/(\\d+)'
    },
    {
      id: 'rule34xxx', name: 'Rule34.xxx', host: 'rule34.xxx', enabled: true, priority: 5,
      urlTemplate: 'https://rule34.xxx/index.php?page=post&s=view&id={id}',
      idPattern: '^(\\d{6,8})$',
      folderHints: ['rule34xxx', 'rule34.xxx', 'r34xxx'], extractor: 'rule34xxx', defaultEsTags: [],
      searchUrl: 'https://rule34.xxx/index.php?page=post&s=list&tags={tags}+video', searchKind: 'tags', postPattern: 'page=post&s=view&id=(\\d+)'
    },
    {
      id: 'e621', name: 'e621', host: 'e621.net', enabled: true, priority: 5,
      urlTemplate: 'https://e621.net/posts/{id}',
      apiUrlTemplate: 'https://e621.net/posts/{id}.json', fetchMethod: 'api',
      idPattern: '^(\\d{6,8})$',
      folderHints: ['e621', 'e6'], extractor: 'e621', defaultEsTags: [],
      searchUrl: 'https://e621.net/posts.json?limit=40&tags={tags}+type:webm', searchKind: 'tags', searchApi: true, postPattern: 'e621\\.net/posts/(\\d+)'
    },
    {
      // Danbooru: read through its JSON API (/posts/<id>.json: tags by kind, source, length). Visitors who
      // aren't logged in can search 2 tags at a time, so searches use at most 2 and keep the videos.
      id: 'danbooru', name: 'Danbooru', host: 'danbooru.donmai.us', enabled: true, priority: 3,
      urlTemplate: 'https://danbooru.donmai.us/posts/{id}',
      apiUrlTemplate: 'https://danbooru.donmai.us/posts/{id}.json', fetchMethod: 'api',
      idPattern: '^(\\d{6,9})$',
      folderHints: ['danbooru', 'donmai'], extractor: 'danbooru', defaultEsTags: [], maxTags: 2,
      searchUrl: 'https://danbooru.donmai.us/posts.json?limit=100&tags={tags}', searchKind: 'tags', searchApi: true, postPattern: 'danbooru\\.donmai\\.us/posts/(\\d+)'
    },
    {
      // Derpibooru (Philomena booru, My Little Pony): read through its JSON API. The image's tags come by name
      // only, so their kinds (character, species, rating...) are looked up too. Searches use the "Everything"
      // filter (56027), else the default filter hides explicit posts.
      id: 'derpibooru', name: 'Derpibooru', host: 'derpibooru.org', enabled: true, priority: 3,
      urlTemplate: 'https://derpibooru.org/images/{id}',
      apiUrlTemplate: 'https://derpibooru.org/api/v1/json/images/{id}', fetchMethod: 'api',
      idPattern: '^(\\d{5,8})$',
      folderHints: ['derpibooru', 'derpi', 'mlp', 'pony'], extractor: 'derpibooru', defaultEsTags: [],
      searchUrl: 'https://derpibooru.org/api/v1/json/search/images?per_page=40&filter_id=56027&q={q}', searchKind: 'derpi', searchApi: true, postPattern: 'derpibooru\\.org/images/(\\d+)'
    },
    {
      id: 'rule34video', name: 'Rule34Video', host: 'rule34video.com', enabled: true, priority: 5,
      urlTemplate: 'https://rule34video.com/video/{id}/',
      idPattern: '^(\\d{6,8})$',
      folderHints: ['rule34video', 'r34video', 'r34v'], extractor: 'rule34video', defaultEsTags: [],
      searchUrl: 'https://rule34video.com/search/{qdash}/', searchKind: 'words', postPattern: 'rule34video\\.com/videos?/(\\d+)/'
    },
    {
      id: 'hanime1', name: 'Hanime1', host: 'hanime1.me', enabled: true, priority: 6,
      urlTemplate: 'https://hanime1.me/watch?v={id}',
      idPattern: '^(\\d{4,6})(?:-(?:2160|1440|1080|720|480|360|240)p?)?$',
      folderHints: ['hanime'], extractor: 'hanime1', defaultEsTags: ['hentai'],
      searchUrl: 'https://hanime1.me/search?query={q}', searchKind: 'words', postPattern: 'watch\\?v=(\\d+)'
    }
  ];

  // Selectors used by the "generic" extractor for sites you add yourself.
  const GENERIC_SELECTORS = {
    ready: 'body',
    title: 'h1',
    artists: '',
    characters: '',
    series: '',
    activities: '',
    tags: 'a[href*="tag"]',
    useMetaKeywords: true
  };

  // ---------------------------------------------------------------------------
  // Words that count as "sexual activities" when a site does not type its tags
  // (Rule34.xyz general tags, Hanime1 genre tags after translation).
  // ---------------------------------------------------------------------------
  const ACTIVITY_TERMS = [
    'sex', 'vaginal', 'vaginal penetration', 'anal', 'anal sex', 'blowjob', 'fellatio', 'oral', 'deepthroat', 'deep throat',
    'throatfuck', 'irrumatio', 'facefuck', 'handjob', 'double handjob', 'footjob', 'thighjob', 'thigh sex', 'sumata', 'assjob',
    'titfuck', 'titjob', 'paizuri', 'cowgirl', 'cowgirl position', 'reverse cowgirl', 'reverse cowgirl position', 'riding',
    'doggy', 'doggystyle', 'doggy style', 'from behind', 'taken from behind', 'prone bone', 'missionary', 'missionary position',
    'mating press', 'full nelson', 'standing sex', 'standing carry', 'spooning', 'lotus position', 'piledriver',
    'creampie', 'cum inside', 'cum in mouth', 'facial', 'cumshot', 'cum on body', 'cum on breasts', 'ejaculation',
    'masturbation', 'fingering', 'cunnilingus', 'rimjob', 'face sitting', 'facesitting', 'grinding', '69',
    'double penetration', 'threesome', 'foursome', 'gangbang', 'orgy', 'group sex', 'assisted fellatio', 'double fellatio',
    'kissing', 'thrusting', 'balls deep', 'deep penetration', 'penetration', 'bouncing breasts', 'squirting', 'lactation',
    'licking penis', 'licking', 'sucking', 'tentacle sex', 'pegging', 'strap-on', 'x-ray', 'internal cumshot'
  ];

  // ---------------------------------------------------------------------------
  // Source tag -> EroScripts tag. Keys are normalized (lowercase, "_" and "-"
  // become spaces). Add your own in Settings.
  // ---------------------------------------------------------------------------
  const ES_TAG_MAP = {
    'blowjob': 'blowjob', 'fellatio': 'blowjob', 'oral': 'blowjob', 'assisted fellatio': 'blowjob', 'double fellatio': 'blowjob', 'licking penis': 'blowjob',
    'deepthroat': 'deepthroat', 'deep throat': 'deepthroat',
    'throatfuck': 'throatfuck', 'irrumatio': 'throatfuck', 'facefuck': 'facefuck',
    'handjob': 'handjob', 'double handjob': 'handjob', 'footjob': 'footjob',
    'thighjob': 'thighjob', 'thigh sex': 'thighjob', 'sumata': 'thighjob',
    'titfuck': 'titfuck', 'titjob': 'titfuck', 'paizuri': 'titfuck', 'breast sex': 'titfuck',
    'cowgirl': 'cowgirl', 'cowgirl position': 'cowgirl', 'woman on top': 'cowgirl', 'girl on top': 'cowgirl',
    'reverse cowgirl': 'reverse-cowgirl', 'reverse cowgirl position': 'reverse-cowgirl',
    'riding': 'riding',
    'doggy': 'doggy', 'doggystyle': 'doggy', 'doggy style': 'doggy', 'from behind': 'doggy', 'taken from behind': 'doggy', 'prone bone': 'doggy',
    'missionary': 'missionary', 'missionary position': 'missionary',
    'mating press': 'mating-press', 'full nelson': 'full-nelson',
    'anal': 'anal', 'anal sex': 'anal', 'vaginal': 'vaginal', 'vaginal penetration': 'vaginal',
    'creampie': 'creampie', 'cum inside': 'creampie', 'internal cumshot': 'creampie',
    'facial': 'facial', 'cum on face': 'facial', 'cumshot': 'cumshot',
    'double penetration': 'double-penetration', 'threesome': 'threesome', 'gangbang': 'gangbang',
    'futanari': 'futanari', 'futa': 'futanari', 'dickgirl': 'futanari',
    'large breasts': 'big-tits', 'big breasts': 'big-tits', 'huge breasts': 'big-tits', 'busty': 'big-tits', 'gigantic breasts': 'big-tits',
    'ahegao': 'ahegao', 'tentacle': 'tentacle', 'tentacles': 'tentacle', 'tentacle sex': 'tentacle',
    'bondage': 'bondage', 'bdsm': 'bdsm', 'femdom': 'femdom', 'uncensored': 'uncensored', 'cosplay': 'cosplay', 'milf': 'milf',
    'monster girl': 'monstergirls', 'furry': 'furry', 'succubus': 'succubus', 'demon girl': 'demon',
    '3d': '3d', '3dcg': '3d', 'koikatsu': 'koikatsu', 'mmd': 'mmd', 'x ray': 'x-ray', 'xray': 'x-ray', 'cross section': 'x-ray',
    'masturbation': 'masturbation', 'strap on': 'strapon', 'strapon': 'strapon', 'pegging': 'strapon',
    'ai generated': 'ai-generated', 'ai': 'ai-generated', 'stable diffusion': 'ai-generated',
    'pov': 'pov', 'first person view': 'pov', 'male pov': 'pov', 'hentai': 'hentai', 'petite': 'petite', 'big ass': 'ass', 'ass focus': 'ass',
    // content tags EroScripts requires (Required Tagging); a source tag that
    // clearly matches turns the tag on, anything vaguer shows under Maybe
    'gay': 'gay', 'yaoi': 'gay', 'male on male': 'gay', 'trans': 'trans', 'transgender': 'trans', 'trans woman': 'trans',
    'monster': 'monster', 'werewolf': 'monster', 'orc': 'monster', 'goblin': 'monster', 'monster girls': 'monstergirls', 'lamia': 'monstergirls', 'slime girl': 'monstergirls',
    'anthro': 'furry', 'kemono': 'furry', 'bestiality': 'animated-bestiality', 'zoophilia': 'animated-bestiality',
    'rape': 'rape', 'non-consensual': 'rape', 'noncon': 'rape', 'guro': 'guro', 'gore': 'guro',
    'incest': 'incest', 'stepmother': 'incest', 'step-mother': 'incest', 'stepsister': 'incest', 'step-sister': 'incest', 'stepdaughter': 'incest', 'step-daughter': 'incest',
    'stepson': 'incest', 'stepbrother': 'incest', 'mother and son': 'incest', 'father and daughter': 'incest', 'brother and sister': 'incest',
    'loli': 'loli', 'shota': 'shota', 'ai video': 'ai-video', 'ai voice': 'ai-voice'
  };

  // ---------------------------------------------------------------------------
  // Hanime1 tags are Chinese. role: activity | tag | series | character | skip.
  // en: English label shown in chips / posts. es: EroScripts tag(s).
  // Unknown tags show up in the app so you can translate them once; your
  // answers are saved here.
  // ---------------------------------------------------------------------------
  const HANIME_DICT = {
    // series / characters you've already met
    '主播女孩重度依賴': { en: 'Needy Streamer Overload', role: 'series' },
    '超天醬': { en: 'KAngel', role: 'character' },
    // genres (from the genre link next to the artist)
    '裏番': { en: 'Hentai', role: 'tag', es: 'hentai' },
    '泡麵番': { en: 'Short hentai', role: 'tag', es: 'hentai' },
    'Motion Anime': { en: 'Motion anime', role: 'tag', es: 'hentai' },
    '3DCG': { en: '3DCG', role: 'tag', es: '3d' },
    '2.5D': { en: '2.5D', role: 'tag' },
    '2D動畫': { en: '2D animation', role: 'tag', es: '2d' },
    'AI生成': { en: 'AI generated', role: 'tag', es: 'ai-generated' },
    'MMD': { en: 'MMD', role: 'tag', es: 'mmd' },
    'Cosplay': { en: 'Cosplay', role: 'tag', es: 'cosplay' },
    '同人作品': { en: 'Doujin', role: 'tag' },
    // quality
    '1080p': { en: '1080p', role: 'skip' }, '720p': { en: '720p', role: 'skip' }, '4K': { en: '4K', role: 'skip' }, '60FPS': { en: '60FPS', role: 'skip' },
    '中文字幕': { en: 'Chinese subs', role: 'skip' }, 'AI解碼': { en: 'AI decensored', role: 'tag' },
    '無碼': { en: 'Uncensored', role: 'tag', es: 'uncensored' }, '斷面圖': { en: 'X-ray', role: 'tag', es: 'x-ray' },
    // acts
    '口交': { en: 'Blowjob', role: 'activity', es: 'blowjob' }, '深喉嚨': { en: 'Deepthroat', role: 'activity', es: 'deepthroat' },
    '乳交': { en: 'Paizuri', role: 'activity', es: 'titfuck' }, '手交': { en: 'Handjob', role: 'activity', es: 'handjob' },
    '足交': { en: 'Footjob', role: 'activity', es: 'footjob' }, '腳交': { en: 'Footjob', role: 'activity', es: 'footjob' },
    '素股': { en: 'Thigh sex', role: 'activity', es: 'thighjob' }, '肛交': { en: 'Anal', role: 'activity', es: 'anal' },
    '內射': { en: 'Creampie', role: 'activity', es: 'creampie' }, '中出': { en: 'Creampie', role: 'activity', es: 'creampie' },
    '顏射': { en: 'Facial', role: 'activity', es: 'facial' }, '口內射精': { en: 'Cum in mouth', role: 'activity' },
    '吞精': { en: 'Swallow', role: 'activity' }, '潮吹': { en: 'Squirting', role: 'activity' },
    '自慰': { en: 'Masturbation', role: 'activity', es: 'masturbation' }, '指交': { en: 'Fingering', role: 'activity' },
    '舔陰': { en: 'Cunnilingus', role: 'activity' }, '接吻': { en: 'Kissing', role: 'activity' }, '舌吻': { en: 'Tongue kiss', role: 'activity' },
    '騎乘位': { en: 'Cowgirl', role: 'activity', es: 'cowgirl' }, '背後位': { en: 'Doggystyle', role: 'activity', es: 'doggy' },
    '正常位': { en: 'Missionary', role: 'activity', es: 'missionary' }, '種付位': { en: 'Mating press', role: 'activity', es: 'mating-press' },
    '火車便當': { en: 'Standing carry', role: 'activity' }, '顏面騎乘': { en: 'Facesitting', role: 'activity' },
    '對面座位': { en: 'Seated facing', role: 'activity' }, '背面座位': { en: 'Reverse seated', role: 'activity', es: 'reverse-cowgirl' },
    '3P': { en: 'Threesome', role: 'activity', es: 'threesome' }, '群交': { en: 'Gangbang', role: 'activity', es: 'gangbang' },
    '二穴同入': { en: 'Double penetration', role: 'activity', es: 'double-penetration' },
    '攝影': { en: 'Camera / filming', role: 'tag' }, '主觀視角': { en: 'POV', role: 'tag', es: 'pov' },
    // body / outfit / misc
    '巨乳': { en: 'Big breasts', role: 'tag', es: 'big-tits' }, '爆乳': { en: 'Huge breasts', role: 'tag', es: 'big-tits' },
    '美腿': { en: 'Legs', role: 'tag' }, '美臀': { en: 'Ass', role: 'tag', es: 'ass' }, '黑皮': { en: 'Dark skin', role: 'tag' },
    '眼鏡娘': { en: 'Glasses', role: 'tag' }, '獸耳': { en: 'Animal ears', role: 'tag' },
    '雙馬尾': { en: 'Twintails', role: 'tag' }, '單馬尾': { en: 'Ponytail', role: 'tag' },
    '水手服': { en: 'Sailor uniform', role: 'tag' }, '制服': { en: 'Uniform', role: 'tag' }, '泳裝': { en: 'Swimsuit', role: 'tag' },
    '兔女郎': { en: 'Bunny girl', role: 'tag' }, '女僕': { en: 'Maid', role: 'tag' }, '絲襪': { en: 'Stockings', role: 'tag' },
    '性感內衣': { en: 'Lingerie', role: 'tag' }, '旗袍': { en: 'Qipao', role: 'tag' }, '和服': { en: 'Kimono', role: 'tag' },
    '淫紋': { en: 'Womb tattoo', role: 'tag' }, '魅魔': { en: 'Succubus', role: 'tag', es: 'succubus' },
    '魔物娘': { en: 'Monster girl', role: 'tag', es: 'monstergirls' }, '觸手': { en: 'Tentacles', role: 'activity', es: 'tentacle' },
    '扶他': { en: 'Futanari', role: 'tag', es: 'futanari' }, '百合': { en: 'Yuri', role: 'tag', es: 'lesbian' },
    '熟女': { en: 'MILF', role: 'tag', es: 'milf' }, '人妻': { en: 'Married woman', role: 'tag' },
    '純愛': { en: 'Vanilla', role: 'tag' }, '後宮': { en: 'Harem', role: 'tag' }, '痴女': { en: 'Slut', role: 'tag' },
    '調教': { en: 'Training', role: 'tag' }, '捆綁': { en: 'Bondage', role: 'tag', es: 'bondage' }, 'SM': { en: 'BDSM', role: 'tag', es: 'bdsm' },
    '催眠': { en: 'Hypnosis', role: 'tag', es: 'hypno' }, 'NTR': { en: 'NTR', role: 'tag', es: 'cheating' }
  };

  // ---------------------------------------------------------------------------
  // Title templates. Same template syntax as the post templates. In titles,
  // list values use only the starred (preferred) chips when any are starred.
  // ---------------------------------------------------------------------------
  const TITLE_TEMPLATES = {
    eroscripts: '{{#if artists}}[{{artists}}] {{/if}}{{characters}}{{#if series}} ({{series}}){{/if}}{{#if titleActivities}} - {{titleActivities}}{{/if}}{{#if videoTitle}} | {{videoTitle}}{{/if}}{{#if multiAxis}} [Multi-Axis]{{/if}}',
    patreon: '{{characters}}{{#if series}} ({{series}}){{/if}}{{#if videoTitle}} | {{videoTitle}}{{/if}}{{#if artists}} by {{artists}}{{/if}}{{#if multiAxis}} [Multi-Axis]{{/if}}',
    // collection posts (several videos): name is the collection's name, count the number of videos
    collectionEs: '{{#if artists}}[{{artists}}] {{/if}}{{#if name}}{{name}}{{else}}{{characters}}{{#if series}} ({{series}}){{/if}}{{/if}} Collection - {{countText}}{{#if multiAxis}} [Multi-Axis]{{/if}}',
    collectionPt: '{{#if name}}{{name}}{{else}}{{characters}}{{#if series}} ({{series}}){{/if}}{{/if}} Collection ({{countText}}){{#if artists}} by {{artists}}{{/if}}{{#if multiAxis}} [Multi-Axis]{{/if}}'
  };

  // ---------------------------------------------------------------------------
  // EroScripts topic template (Discourse markdown + BBCode). Follows the order
  // of EroScripts' own new-topic template: Preview, Details (About the video),
  // Notes, Length and heatmap (Length and speed), Video link (Finding the
  // video), Script. Download counts: the script files are plain links (no
  // "|attachment"), so EroScripts shows how many times each was downloaded.
  // The post picture is the one link to the video, so every open is counted
  // in one place (EroScripts counts clicks on linked images too). Colors are the
  // beach blues: #A7E6FF (light), #3ABEF9 (main), #3572EF (deep).
  // Hidden Thumbnail block for the topic list, then the preview clips, the
  // details, the script overview (one speed line per uploaded funscript), where
  // to find the video, the download (or Patreon link for paid), commissions,
  // and a grid of recent posts that are only linked images.
  // ---------------------------------------------------------------------------
  // library pictures that come with the app: none (add your own in Settings › Library section)
  const LIBRARY_PICS = [];
  const ES_TEMPLATE = `{{#if thumb}}
[details="Thumbnail"]
![{{thumb.name}}|{{thumb.w}}x{{thumb.h}}]({{thumb.src}})
[/details]
{{/if}}
[center][size=5][color=#3ABEF9]**{{title}}**[/color][/size][/center]
{{#if badgesMd}}
{{badgesMd}}
{{/if}}

### [color=#3ABEF9]Preview[/color]
{{#if previewMain}}
[center]![{{previewMain.name}}|{{previewMain.w}}x{{previewMain.h}}]({{previewMain.src}})[/center]
{{#each previewRows}}
{{#if single}}
[center]![{{item.name}}|{{item.w}}x{{item.h}}, 60%]({{item.src}})[/center]
{{else}}
[grid]
{{#each items}}
![{{name}}|{{w}}x{{h}}]({{src}})
{{/each}}
[/grid]
{{/if}}
{{/each}}
{{else}}
{{#if previewGrid}}
[grid]
{{#each previews}}
![{{name}}|{{w}}x{{h}}]({{src}})
{{/each}}
[/grid]
{{else}}
{{#each previews}}
[center]![{{name}}|{{w}}x{{h}}]({{src}})[/center]
{{/each}}
{{/if}}
{{/if}}
{{#unless previews}}
[center]*Preview clips coming soon*[/center]
{{/unless}}

{{#if hasVideoInfo}}
### [color=#3ABEF9]About the video[/color]
{{#if videoTitle}}
* **Title:** {{videoTitle}}
{{/if}}
{{#if artists}}
* **Artist:** {{artists}}{{#if originalArtistUrl}} ([support the artist]({{originalArtistUrl}})){{/if}}
{{/if}}
{{#if characters}}
* **Character(s):** {{characters}}
{{/if}}
{{#if series}}
* **Series:** {{series}}
{{/if}}
{{#if activities}}
* **Action:** {{activities}}
{{/if}}
{{#if release}}
* **Released:** {{release}}
{{/if}}
{{/if}}

### [color=#3ABEF9]Notes[/color]
{{#if notes}}
{{notes}}

{{/if}}
{{#if devices}}
* **Tested with:** {{devices}}
{{/if}}
{{#if multiAxis}}
* **Axes:** {{axes}}
{{/if}}
{{#if tool}}
* Made with **{{tool}}**{{#if creator}} by **{{creator}}**{{/if}}
{{else}}
{{#if creator}}
* Scripted by **{{creator}}**
{{/if}}
{{/if}}

### [color=#3ABEF9]Length and speed[/color]
{{#each speedRows}}
{{#if heading}}
**{{heading}}**{{#if note}}: {{note}}{{/if}}
{{else}}
{{#if note}}
{{note}}
{{/if}}
{{/if}}
{{#each files}}
{{#if axisLabel}}{{axisLabel}} · {{/if}}**{{duration}}** · {{actions}} actions · avg {{avgSpeed}} · peak {{maxSpeed}}
{{#if graph}}
![{{graph.name}}|{{graph.w}}x{{graph.h}}]({{graph.src}})
{{/if}}
{{/each}}

{{/each}}
{{#if lengthNote}}
{{lengthNote}}
{{/if}}
{{#if timelapse}}
**From first draft to finished** · {{timelapse.editsText}}
![{{timelapse.name}}|{{timelapse.w}}x{{timelapse.h}}]({{timelapse.src}})
{{/if}}

### [color=#3ABEF9]Finding the video[/color]
{{#if sourceUrl}}
{{#if variantPicsMd}}
{{variantPicsMd}}
{{else}}
{{#if versionFrames}}
[grid]
{{#each versionFrames}}
[![{{alt}}|{{w}}x{{h}}]({{src}})]({{url}})
{{/each}}
[/grid]
[center][size=2]This video is posted in {{versionCount}} versions (different outfits); the first is the one I scripted to, and the script fits all of them. Click a picture to open that version's post.[/size][/center]
{{else}}
{{#if sourceThumb}}
[center][![{{sourceSite}} post {{sourceId}}|{{sourceThumb.w}}x{{sourceThumb.h}}]({{sourceThumb.src}})]({{sourceUrl}})
{{#if mainLabelText}}**{{mainLabelText}}**
{{/if}}[size=2]Click the picture to open the post on {{sourceSite}}[/size][/center]
{{else}}
**[Open the video on {{sourceSite}} (post {{sourceId}})]({{sourceUrl}})**{{#if mainLabelText}} · {{mainLabelText}}{{/if}}
{{/if}}
{{/if}}
{{/if}}
{{/if}}
{{#if altSourcesMd}}
{{altSourcesMd}}
{{/if}}

{{#if lockedMd}}
{{lockedMd}}

{{/if}}
### [color=#3ABEF9]{{#if paid}}Get the script{{else}}{{downloadHeading}}{{/if}}[/color]
{{#if paid}}
[center]{{paidGetMd}}
{{#if tierName}}
[size=2]Included in the {{tierName}} tier{{#if price}} ({{price}}){{/if}} and up[/size]
{{/if}}
{{#if versionsText}}
[size=2]Versions included: {{versionsText}}[/size]
{{/if}}
{{#each versionNotes}}
[size=2]{{#if label}}**{{label}}:** {{/if}}{{note}}[/size]
{{/each}}
[/center]
{{else}}
{{downloadMd}}

{{#if splitMd}}
{{splitMd}}

{{/if}}
{{#if patreonPostUrl}}
[size=2]Also posted on Patreon: [{{patreonTitleMd}}]({{patreonPostUrl}})[/size]
{{/if}}
{{/if}}
{{#if esRecs}}

### [color=#3ABEF9]Other scripts for this video[/color]
[size=2]Other scripters have made scripts for this video too, if you'd like to compare or want a different feel:[/size]
{{#each esRecs}}

{{url}}
{{/each}}
{{/if}}
{{#if library}}

### [color=#3ABEF9]{{libraryName}}[/color]
[center][![{{libraryName}}|{{library.w}}x{{library.h}}]({{library.src}})]({{libraryUrl}})
**You can find all my free and paid scripts in [{{libraryName}}]({{libraryUrl}})!**
[/center]
{{/if}}
{{#if commissions}}

{{#if commissionsIcon}}![icon|{{commissionsIcon.w}}x{{commissionsIcon.h}}]({{commissionsIcon.src}}) {{/if}}**Commissions:** {{commissionsText}} [{{commissionsHost}}]({{commissionsUrl}})
{{/if}}

{{#if patreonHomeUrl}}
[center]More scripts on [my Patreon]({{patreonHomeUrl}})[/center]
{{/if}}
{{#if badgeRecsMd}}

{{badgeRecsMd}}
{{/if}}
{{#if recentPosts}}

### [color=#3ABEF9]More of my {{#if paid}}paid{{else}}free{{/if}} scripts[/color]
Check out my earlier funscripts here on EroScripts: click a picture to open that post.
{{recentPostsMd}}
{{/if}}
`;

  // Patreon post body (simple markdown, converted to rich text when copied).
  // No video link here: the EroScripts topic says where to find the video.
  const PATREON_TEMPLATE = `{{#if patreonImage}}
![{{patreonImage.name}}]({{patreonImage.src}})
{{/if}}
{{#if badgesPtMd}}
{{badgesPtMd}}

{{/if}}
{{#if artists}}
**Artist:** {{artists}}
{{/if}}
{{#if characters}}
**Character(s):** {{characters}}
{{/if}}
{{#if series}}
**Series:** {{series}}
{{/if}}
{{#unless noLength}}
**Length:** {{duration}}{{#if multiAxis}} · **Axes:** {{axes}}{{/if}}
{{/unless}}
{{#if devices}}
**Tested with:** {{devices}}
{{/if}}

{{#if notes}}
{{notes}}

{{/if}}
{{#unless noEsLink}}
**Previews, where to find the video, and discussion:** [EroScripts topic]({{esTopicUrl}})
{{/unless}}

{{#if paid}}
### [color=#3ABEF9]Download[/color]
[{{downloadLabel}}]({{megaUrl}})
{{#if versionsText}}
Versions included: {{versionsText}}
{{/if}}
{{#each versionNotes}}
{{#if label}}**{{label}}:** {{/if}}{{note}}
{{/each}}
{{else}}
This one is free. Grab the funscript from the EroScripts topic above{{#if freeGateUrl}} or from its [download page]({{freeGateUrl}}){{/if}}.
{{#if splitPtMd}}
{{splitPtMd}}
{{/if}}
{{/if}}
{{#if libraryUrl}}

**{{libraryName}}:** every free and paid script in one place at [{{libraryHost}}]({{libraryUrl}}).
{{/if}}

{{#if commissions}}

**Commissions:** {{commissionsText}} [{{commissionsHost}}]({{commissionsUrl}})
{{/if}}

{{#unless noThanks}}
Thank you for the support!
{{/unless}}
`;

  // ---------------------------------------------------------------------------
  // Collection posts: several videos in one topic. Each video is a section that
  // opens when its picture is clicked (HTML <details> with the picture as its
  // header, which EroScripts allows), so the pictures sit at the top, one per
  // video, all the same size. Inside: its other previews, details, length and
  // speed, where to find it (its picture, other versions and other uploads)
  // and its script files. The HTML lines are kept as they are: EroScripts
  // reads BBCode and markdown only outside them, so the header is plain HTML.
  // ---------------------------------------------------------------------------
  const ES_COLLECTION_TEMPLATE = `{{#if thumb}}
[details="Thumbnail"]
![{{thumb.name}}|{{thumb.w}}x{{thumb.h}}]({{thumb.src}})
[/details]
{{/if}}
[center][size=5][color=#3ABEF9]**{{title}}**[/color][/size][/center]
{{#if badgesMd}}
{{badgesMd}}
{{/if}}
[center]**{{countText}}** in one post{{#if totalLength}} · {{totalLength}} in all{{/if}}{{#if axesAll}} · {{axesAll}}{{/if}}[/center]
{{#if zipMd}}
{{zipMd}}
{{/if}}

### [color=#3ABEF9]The videos[/color]
[size=2]Click a video's picture to open it: its other previews, length and speed, where to find it, and its script files.[/size]

{{#each items}}
<details>
<summary><b>{{number}}. {{labelHtml}}</b> · {{duration}}{{#if multiAxis}} · {{axes}}{{/if}}<br>{{#if cover}}<img src="{{cover.src}}" alt="{{labelHtml}}" width="{{cover.w}}" height="{{cover.h}}">{{/if}}{{#if openBtn}} <img src="{{openBtn.src}}" alt="{{openBtn.alt}}" width="{{openBtn.w}}" height="{{openBtn.h}}">{{/if}}</summary>

{{#if morePreview}}
[center]![{{morePreview.name}}|{{morePreview.w}}x{{morePreview.h}}]({{morePreview.src}})[/center]
{{/if}}
{{#if morePreviews}}
[grid]
{{#each morePreviews}}
![{{name}}|{{w}}x{{h}}]({{src}})
{{/each}}
[/grid]
{{/if}}
{{#if hasVideoInfo}}
[color=#3ABEF9]**About the video**[/color]
{{#if videoTitle}}
* **Title:** {{videoTitle}}
{{/if}}
{{#if artists}}
* **Artist:** {{artists}}{{#if originalArtistUrl}} ([support the artist]({{originalArtistUrl}})){{/if}}
{{/if}}
{{#if characters}}
* **Character(s):** {{characters}}
{{/if}}
{{#if series}}
* **Series:** {{series}}
{{/if}}
{{#if activities}}
* **Action:** {{activities}}
{{/if}}

{{/if}}
{{#if notes}}
{{notes}}

{{/if}}
[color=#3ABEF9]**Length and speed**[/color]
{{#each speedRows}}
{{#if heading}}
**{{heading}}**{{#if note}}: {{note}}{{/if}}
{{else}}
{{#if note}}
{{note}}
{{/if}}
{{/if}}
{{#each files}}
{{#if axisLabel}}{{axisLabel}} · {{/if}}**{{duration}}** · {{actions}} actions · avg {{avgSpeed}} · peak {{maxSpeed}}
{{#if graph}}
![{{graph.name}}|{{graph.w}}x{{graph.h}}]({{graph.src}})
{{/if}}
{{/each}}

{{/each}}
{{#if lengthNote}}
{{lengthNote}}

{{/if}}
[color=#3ABEF9]**Finding the video**[/color]
{{#if sourceUrl}}
{{#if variantPicsMd}}
{{variantPicsMd}}
{{else}}
{{#if versionFrames}}
[grid]
{{#each versionFrames}}
[![{{alt}}|{{w}}x{{h}}]({{src}})]({{url}})
{{/each}}
[/grid]
[center][size=2]This video is posted in {{versionCount}} versions (different outfits); the first is the one I scripted to. Click a picture to open that version's post.[/size][/center]
{{else}}
{{#if sourceThumb}}
[center][![{{sourceSite}} post {{sourceId}}|{{sourceThumb.w}}x{{sourceThumb.h}}]({{sourceThumb.src}})]({{sourceUrl}})
{{#if mainLabelText}}**{{mainLabelText}}**
{{/if}}[size=2]Click the picture to open the post on {{sourceSite}}[/size][/center]
{{else}}
**[Open the video on {{sourceSite}} (post {{sourceId}})]({{sourceUrl}})**{{#if mainLabelText}} · {{mainLabelText}}{{/if}}
{{/if}}
{{/if}}
{{/if}}
{{else}}
*No link for this one yet.*
{{/if}}
{{#if altSourcesMd}}
{{altSourcesMd}}
{{/if}}

{{#if paid}}
[size=2]In the download: {{scriptNames}}[/size]
{{else}}
[color=#3ABEF9]**{{downloadHeading}}**[/color]
{{downloadMd}}
{{/if}}

</details>

{{/each}}

### [color=#3ABEF9]Notes[/color]
{{#if notes}}
{{notes}}

{{/if}}
{{#if characters}}
* **Character(s):** {{characters}}
{{/if}}
{{#if series}}
* **Series:** {{series}}
{{/if}}
{{#if artistsAll}}
* **Artist(s):** {{artistsAll}}
{{/if}}
{{#if devices}}
* **Tested with:** {{devices}}
{{/if}}
{{#if tool}}
* Made with **{{tool}}**{{#if creator}} by **{{creator}}**{{/if}}
{{else}}
{{#if creator}}
* Scripted by **{{creator}}**
{{/if}}
{{/if}}


### [color=#3ABEF9]{{#if paid}}Get the scripts{{else}}Script files{{/if}}[/color]
{{#if paid}}
[center]{{paidGetMd}}
{{#if tierName}}
[size=2]Included in the {{tierName}} tier{{#if price}} ({{price}}){{/if}} and up[/size]
{{/if}}
[/center]
{{else}}
Each video's script files are in its section above: click its picture.
{{#if splitMd}}

{{splitMd}}

{{/if}}
{{#if patreonPostUrl}}
[size=2]Also posted on Patreon: [{{patreonTitleMd}}]({{patreonPostUrl}})[/size]
{{/if}}
{{/if}}
{{#if library}}

### [color=#3ABEF9]{{libraryName}}[/color]
[center][![{{libraryName}}|{{library.w}}x{{library.h}}]({{library.src}})]({{libraryUrl}})
**You can find all my free and paid scripts in [{{libraryName}}]({{libraryUrl}})!**
[/center]
{{/if}}
{{#if commissions}}

{{#if commissionsIcon}}![icon|{{commissionsIcon.w}}x{{commissionsIcon.h}}]({{commissionsIcon.src}}) {{/if}}**Commissions:** {{commissionsText}} [{{commissionsHost}}]({{commissionsUrl}})
{{/if}}

{{#if patreonHomeUrl}}
[center]More scripts on [my Patreon]({{patreonHomeUrl}})[/center]
{{/if}}
{{#if badgeRecsMd}}

{{badgeRecsMd}}
{{/if}}
{{#if recentPosts}}

### [color=#3ABEF9]More of my {{#if paid}}paid{{else}}free{{/if}} scripts[/color]
Check out my earlier funscripts here on EroScripts: click a picture to open that post.
{{recentPostsMd}}
{{/if}}
`;

  // ---------------------------------------------------------------------------
  // Batch collections: many videos in one post, made without setting each one up.
  // Each video is one compact row: its animated preview, its title (from its tags),
  // its length and axes, a link to its post and its funscripts, with a line under it.
  // The Patreon post uses the collection template (a numbered list of the videos).
  // ---------------------------------------------------------------------------
  const ES_BATCH_TEMPLATE = `{{#if thumb}}
[details="Thumbnail"]
![{{thumb.name}}|{{thumb.w}}x{{thumb.h}}]({{thumb.src}})
[/details]
{{/if}}
[center][size=5][color=#3ABEF9]**{{title}}**[/color][/size][/center]
{{#if badgesMd}}
{{badgesMd}}
{{/if}}
[center]**{{countText}}** in one post{{#if totalLength}} · {{totalLength}} in all{{/if}}{{#if axesAll}} · {{axesAll}}{{/if}}[/center]
{{#if zipMd}}
{{zipMd}}
{{/if}}
{{#if notes}}

{{notes}}
{{/if}}

### [color=#3ABEF9]The videos[/color]
[size=2]Each one: its preview, a link to the video{{#if paid}}{{else}} and its funscripts{{/if}}.[/size]

---

{{#each items}}
{{#if batchPic}}
![{{picAlt}}|{{batchPic.w}}x{{batchPic.h}}]({{batchPic.src}})
{{/if}}
**{{number}}. {{labelMd}}** · {{duration}}{{#if multiAxis}} · {{axes}}{{/if}}{{#if sourceLinkMd}} · {{sourceLinkMd}}{{/if}}
{{batchFilesMd}}

---

{{/each}}
### [color=#3ABEF9]Notes[/color]
{{#if devices}}
* **Tested with:** {{devices}}
{{/if}}
{{#if tool}}
* Made with **{{tool}}**{{#if creator}} by **{{creator}}**{{/if}}
{{else}}
{{#if creator}}
* Scripted by **{{creator}}**
{{/if}}
{{/if}}


### [color=#3ABEF9]{{#if paid}}Get the scripts{{else}}Script files{{/if}}[/color]
{{#if paid}}
[center]{{paidGetMd}}
{{#if tierName}}
[size=2]Included in the {{tierName}} tier{{#if price}} ({{price}}){{/if}} and up[/size]
{{/if}}
[/center]
{{else}}
Each video's funscripts are under its preview above.
{{#if splitMd}}

{{splitMd}}

{{/if}}
{{#if patreonPostUrl}}
[size=2]Also posted on Patreon: [{{patreonTitleMd}}]({{patreonPostUrl}})[/size]
{{/if}}
{{/if}}
{{#if library}}

### [color=#3ABEF9]{{libraryName}}[/color]
[center][![{{libraryName}}|{{library.w}}x{{library.h}}]({{library.src}})]({{libraryUrl}})
**You can find all my free and paid scripts in [{{libraryName}}]({{libraryUrl}})!**
[/center]
{{/if}}
{{#if commissions}}

{{#if commissionsIcon}}![icon|{{commissionsIcon.w}}x{{commissionsIcon.h}}]({{commissionsIcon.src}}) {{/if}}**Commissions:** {{commissionsText}} [{{commissionsHost}}]({{commissionsUrl}})
{{/if}}

{{#if patreonHomeUrl}}
[center]More scripts on [my Patreon]({{patreonHomeUrl}})[/center]
{{/if}}
{{#if badgeRecsMd}}

{{badgeRecsMd}}
{{/if}}
{{#if recentPosts}}

### [color=#3ABEF9]More of my {{#if paid}}paid{{else}}free{{/if}} scripts[/color]
Check out my earlier funscripts here on EroScripts: click a picture to open that post.
{{recentPostsMd}}
{{/if}}
`;

  const PATREON_COLLECTION_TEMPLATE = `{{#if patreonImage}}
![{{patreonImage.name}}]({{patreonImage.src}})
{{/if}}
{{#if badgesPtMd}}
{{badgesPtMd}}

{{/if}}
**{{countText}}** in this collection{{#if totalLength}} ({{totalLength}} in all){{/if}}:
{{#each items}}
{{number}}. **{{labelMd}}** · {{duration}}{{#if multiAxis}} · {{axes}}{{/if}}
{{/each}}

{{#if characters}}
**Character(s):** {{characters}}
{{/if}}
{{#if series}}
**Series:** {{series}}
{{/if}}
{{#if artistsAll}}
**Artist(s):** {{artistsAll}}
{{/if}}
{{#if devices}}
**Tested with:** {{devices}}
{{/if}}

{{#if notes}}
{{notes}}

{{/if}}
{{#unless noEsLink}}
**Previews, where to find each video, and discussion:** [EroScripts topic]({{esTopicUrl}})
{{/unless}}

{{#if paid}}
### [color=#3ABEF9]Download[/color]
[{{downloadLabel}}]({{megaUrl}}) (all {{scriptCount}} funscript files)
{{else}}
These are free. Grab the funscripts from the EroScripts topic above{{#if freeGateUrl}} or from the [download page]({{freeGateUrl}}){{/if}}.
{{#if splitPtMd}}
{{splitPtMd}}
{{/if}}
{{/if}}
{{#if libraryUrl}}

**{{libraryName}}:** every free and paid script in one place at [{{libraryHost}}]({{libraryUrl}}).
{{/if}}

{{#if commissions}}

**Commissions:** {{commissionsText}} [{{commissionsHost}}]({{commissionsUrl}})
{{/if}}

{{#unless noThanks}}
Thank you for the support!
{{/unless}}
`;

  AIR.DEFAULTS = {
    schema: 1,
    // Bumped when the built-in post templates change; older saved templates
    // are kept as a backup (esTemplatePrev / patreonTemplatePrev) and replaced.
    templatesRev: 13,
    creator: 'YourName', // your name in posts (a sample until you change it in Settings › General)
    tool: '', // your scripting program, for the "Made with" line (blank = no line)
    alwaysEsTags: [],
    sr6View: { yaw: -155, elev: 15, roll: 0, zoom: 1.1 },
    mega: { cmdDir: '', root: '/Funscripts', backupFree: true },
    // MegaNavy (a self-hosted download page server): paid posts link to its sign-in page instead of the raw MEGA folder
    meganavy: { on: false, url: 'http://meganavy:8081', token: '', host: 'files' }, // host: 'files' = funscripts on the Pi, 'mega' = MEGA folder
    // Library section: a section in every EroScripts topic (your picture linking to your script library)
    // and a line in the Patreon text. use = the pictures to rotate through (built-in ids or
    // your own files' paths), rotate: 'next' (in order, one per post) or 'random'.
    library: { on: false, name: 'My script library', url: 'https://example.com/library', use: [], own: [], rotate: 'next', next: 0 },
    // url: your commissions page (details, pricing, open or closed); icon: a small picture in front of the line
    commissions: { on: false, discord: '', url: 'https://example.com/commissions', text: 'I take script commissions. Details, pricing and whether I\'m open:', icon: '' },
    recentCount: 6,
    // the earlier posts' pictures: 'table' keeps the rows lined up when EroScripts adds its click
    // counts under them; 'grid' is EroScripts' picture grid
    recentLayout: 'table',
    // labels for other uploads that are another version of the video (on top of its characters);
    // shown in their link text ("Sankaku Complex - Heart of Hope Juno, Nude") and under their pictures
    altLabels: ['Nude', 'Clothed', 'Skimpy', 'Blacked', 'Pubic Hair', 'Bigger Proportions', 'Anal', 'Vaginal', 'Futa', 'Outfit 1', 'Outfit 2', 'Outfit 3'],
    customFonts: [], // your special fonts for the picture text: { family, file, from }
    patreonSafe: { text: 'Previews on the EroScripts post', sub: 'Link in the post below' },
    patreonHomeUrl: 'https://www.patreon.com/YourName', // your Patreon page (a sample until you change it)
    // "Click for Video" text on the picture in Finding the video (your saved look)
    srcPicLogo: { on: false, x: 0.12, y: 0.16, size: 0.22 }, // the source site's logo on that picture
    srcPicText: { on: false, value: 'Click for Video', font: 'Creepster', size: 0.2, x: 0.5, y: 0.82, fill: '#ff8a1f', stroke: '#140600', strokeW: 0.14, glow: true, glowColor: '#ff4d00', caps: false },
    patreonNewPostUrl: 'https://www.patreon.com/posts/new', // where "Open Patreon editor" goes
    defaultDevices: ['sr6'],
    deviceLabels: { 'sr6': 'SR6', 'osr2': 'OSR2', 'the-handy': 'The Handy', 'the-handy-2': 'The Handy 2', 'the-handy-2-pro': 'The Handy 2 Pro', 'keon': 'Keon', 'ssr1': 'SSR1', 'funsr-pro': 'FUNSR Pro', 'sr-mini': 'SR Mini' },
    defaultDisplay: 'animation',
    defaultVr: 'non-vr',
    defaultScriptType: 'action-based',
    paidTierName: '',
    paidPrice: '',
    outputFolderName: '{name}_post',
    // every video's post folder (draft, previews, thumbnails) goes in here; blank = next to the video
    postFolderRoot: '',
    ffmpegPath: '',
    adGuard: { on: true, hosts: [] },
    clip: { seconds: 6, count: 4, fps: 15, height: 300, format: 'webp', quality: 70, stroker: 'sr6', strokerWidthRatio: 0.8, showGraph: true, device: 'overlay', postLayout: 'featured', twistMarker: 'auto', depthGauge: 'all' },
    // where the device sits over the video: box centre (0..1) and height share
    overlay: { x: 0.84, y: 0.58, size: 0.85 },
    toon: { outline: '#3ABEF9', width: 5 },
    thumb: { width: 200, height: 140, seconds: 3, fps: 12, format: 'webp' },
    heatmap: { width: 690, height: 52 },
    // one speed line per uploaded funscript (replaces the heatmap in posts)
    speedGraph: { width: 690, height: 72 },
    patreonImage: { blur: 28, feather: 0.35, mode: 'blur', maxWidth: 1280, gifWidth: 800, gifFps: 12 },
    // wind effect on the blurred Patreon image (each post gets its own random look)
    wind: { on: true, strength: 50, seconds: 4 },
    // your logo as a watermark (logo: your picture; blank = the Paidscripts.fun logo). style: rotate (the next variant for each new post) or
    // one of original, clouds, wind, ocean (each also with -contrast).
    // pos: centre (0..1) and width (share of the picture).
    watermark: { on: false, logo: '', style: 'rotate', counter: 0, period: 4, clip: { x: 0.9, y: 0.14, size: 0.16, opacity: 0.85 }, patreon: { x: 0.88, y: 0.13, size: 0.15, opacity: 0.85 }, thumb: { on: false, x: 0.8, y: 0.2, size: 0.32, opacity: 0.9 } },
    // Patreon membership tiers, gentlest to strongest. effect = the default
    // animation for the Patreon image (breeze, ripple, swell, riptide,
    // waterspout, hurricane). free: true = free posts for followers (Patreon has no free tier,
    // so these posts are public).
    // single / multi: the longest script (in seconds) the tier covers for
    // single-axis stroke and for multi-axis scripts; null = any length, 0 = none.
    // auto: false = never picked automatically (it gets everything a lower tier does).
    tiers: [
      { id: 'breeze', name: 'Followers', price: 'Free', free: true, effect: 'breeze', single: 59, multi: 0 },
      { id: 'ripple', name: 'Bronze', price: '$3/mo', effect: 'ripple', single: 300, multi: 60 },
      { id: 'swell', name: 'Silver', price: '$5/mo', effect: 'swell', single: 600, multi: 300 },
      { id: 'riptide', name: 'Gold', price: '$10/mo', effect: 'riptide', single: null, multi: null },
      { id: 'waterspout', name: 'Platinum', price: '$20/mo', effect: 'waterspout', single: null, multi: null, auto: false },
      { id: 'hurricane', name: 'Diamond', price: '$40/mo', effect: 'hurricane', single: null, multi: null, auto: false }
    ],
    defaultPaidTier: 'ripple',
    sites: SITES,
    genericSelectors: GENERIC_SELECTORS,
    activityTerms: ACTIVITY_TERMS,
    esTagMap: ES_TAG_MAP,
    hanimeDict: HANIME_DICT,
    // Badges (step 4). Themes: a holiday or season, suggested from "from" to "to" (MM-DD) plus themeLagDays
    // days after (rule: easter / thanksgiving follow that day each year, "before" days ahead of it).
    // Their color goes on the badge and on the topic's headings (themeColorSections).
    themes: [
      { id: 'new-year', name: "New Year's", tagline: 'kiss at midnight and keep going', emoji: '🥂🎆', color: '#D4A017', from: '12-26', to: '01-03' },
      { id: 'winter', name: 'Winter', tagline: "let's keep each other warm", emoji: '❄️🔥', color: '#3FA9F5', from: '01-04', to: '02-28' },
      { id: 'valentines', name: "Valentine's", tagline: 'be my naughty valentine', emoji: '💘🍫', color: '#E8457A', from: '02-01', to: '02-14' },
      { id: 'st-patricks', name: "St. Patrick's", tagline: 'get lucky tonight', emoji: '🍀🍺', color: '#2E9E44', from: '03-08', to: '03-17' },
      { id: 'spring', name: 'Spring Fling', tagline: "everything's in heat", emoji: '🌸🐝', color: '#E86AA6', from: '03-20', to: '05-31' },
      { id: 'easter', name: 'Easter', tagline: 'hunting for more than eggs', emoji: '🐰🥚', color: '#A66BD3', rule: 'easter', before: 14 },
      { id: 'pride', name: 'Pride', tagline: 'all the flavors, all the fun', emoji: '🏳️‍🌈💋', color: '#9B59B6', from: '06-01', to: '06-30' },
      { id: 'summer', name: 'Summer Heat', tagline: 'swimsuits optional', emoji: '☀️👙', color: '#E8931A', from: '06-01', to: '08-31' },
      { id: 'july-4', name: 'Fourth of July', tagline: 'fireworks in the bedroom', emoji: '🎆🇺🇸', color: '#D93A3A', from: '06-25', to: '07-04' },
      { id: 'fall', name: 'Fall', tagline: 'sweater weather, sweaty nights', emoji: '🍂☕', color: '#D2691E', from: '09-01', to: '09-30' },
      { id: 'halloween', name: 'Halloween', tagline: 'the spooky month', emoji: '👻', color: '#FF7A1A', from: '10-01', to: '10-31' },
      { id: 'no-nut-november', name: 'No Nut November', tagline: 'good luck with that', emoji: '🥜🚫', color: '#A1887F', from: '11-01', to: '11-30' },
      { id: 'thanksgiving', name: 'Thanksgiving', tagline: 'we eating good', emoji: '🍽️', color: '#C8862B', rule: 'thanksgiving', before: 24 },
      { id: 'christmas', name: 'Christmas', tagline: "we're on the naughty list", emoji: '😈🎄🎁', color: '#E0333C', from: '12-01', to: '12-25' }
    ],
    themeLagDays: 7,
    themeColorSections: true,
    // sub-badges: what's in it. match = tags that suggest it; themes = suggested along with those themes
    subBadges: [
      { id: 'monster-girls', name: 'Monster Girls', emoji: '🐍', color: '#7CB342', themes: ['halloween'], match: ['monster girl', 'lamia', 'slime girl', 'harpy', 'centaur', 'arachne'] },
      { id: 'nightmare-waifus', name: 'Nightmare Waifus', emoji: '😱', color: '#9C27B0', themes: ['halloween'], match: [] },
      { id: 'witches', name: 'Witches', emoji: '🧙‍♀️', color: '#7E57C2', themes: ['halloween'], match: ['witch'] },
      { id: 'vampires', name: 'Vampires', emoji: '🧛‍♀️', color: '#C62828', themes: ['halloween'], match: ['vampire'] },
      { id: 'succubi', name: 'Succubi', emoji: '😈', color: '#D81B60', themes: ['halloween', 'valentines'], match: ['succubus', 'demon girl'] },
      { id: 'santas-helpers', name: "Santa's Helpers", emoji: '🎅', color: '#E53935', themes: ['christmas'], match: ['christmas', 'santa'] },
      { id: 'bunny-girls', name: 'Bunny Girls', emoji: '🐰', color: '#EC407A', themes: ['easter'], match: ['bunny girl', 'bunnysuit', 'bunny ears'] },
      { id: 'beach-babes', name: 'Beach Babes', emoji: '🏖️', color: '#0288D1', themes: ['summer'], match: ['bikini', 'swimsuit', 'beach'] },
      { id: 'elves', name: 'Elves', emoji: '🧝‍♀️', color: '#43A047', themes: ['christmas'], match: ['elf'] },
      { id: 'tentacles', name: 'Tentacles', emoji: '🐙', color: '#5E35B1', themes: [], match: ['tentacle'] }
    ],
    // posts in "More <theme> scripts" and "More <sub-badge> scripts" at the bottom
    badgeRecCount: 3,
    // each badge can link to a page about it (MegaNavy badge pages): {site} = your library's site,
    // {library} = your library link, {id} = the badge's id. Themes are at /t/<id>, sub-badges at /b/<id>
    // (MegaNavy's badge pages); stroke styles use the library filtered by them.
    badgePages: { on: false, theme: '{site}/t/{id}', sub: '{site}/b/{id}', stroke: '{library}?stroke={id}' },
    // stroke style (Auto): "Full strokes" when this share of strokes use at least fullStrokeMin of the range
    fullStrokeMin: 75, fullStrokeShare: 0.6,
    // the Patreon post gets exactly the EroScripts title (the tick under the titles, step 4)
    sameTitle: true,
    titleTemplates: TITLE_TEMPLATES,
    esTemplate: ES_TEMPLATE,
    patreonTemplate: PATREON_TEMPLATE,
    esCollectionTemplate: ES_COLLECTION_TEMPLATE,
    esBatchTemplate: ES_BATCH_TEMPLATE,
    patreonCollectionTemplate: PATREON_COLLECTION_TEMPLATE,
    // collection posts: the size of each video's picture at the top (all the same)
    // what goes in the Patreon text and the other sites' text (Design tab › Patreon and other sites):
    // a part set to false is left out there (missing = in)
    textParts: { patreon: {}, other: {} },
    // which sites the searches use by default (Settings › Sites to search); a site set to false is left out
    siteSearch: { find: {}, alts: {} },
    customBlocks: [], // your own Design blocks (Design tab › My blocks)
    collection: { coverWidth: 480, btnEdge: 660 }, // btnEdge: the collection "click to open" buttons end this far from the left (px)
    // words Patreon flags, highlighted in the previews and the checklist before posting (Settings › Content check).
    // A built-in list of words about minors always stops the post; block adds more words that stop it too.
    contentCheck: {
      block: [],
      review: ['young', 'younger', 'kid', 'child', 'children', 'teen', 'teenager', 'teenage', 'schoolgirl', 'school girl', 'cub',
        'gore', 'guro', 'snuff', 'vore', 'scat', 'bestiality', 'zoophilia', 'rape', 'non-con', 'noncon', 'incest', 'necrophilia', 'unconscious', 'drugged']
    },
    esCategories: { free: { id: 14, name: 'Scripts › Free Scripts' }, paid: { id: 15, name: 'Scripts › Paid Scripts' } },
    maxEsTags: 30
  };

  // EroScripts tag groups and the full tag list come from es-tags.js (a
  // snapshot; refresh it from the Tags card while logged in).
  AIR.LIBRARY_PICS = LIBRARY_PICS;
  AIR.applyEsTags = function (snapshot) {
    if (snapshot && snapshot.tags && snapshot.groups) AIR.ES_TAGS = snapshot;
    const T = AIR.ES_TAGS || { groups: {}, requiredGroups: [], tags: {} };
    AIR.ES_REQUIRED_GROUPS = {};
    for (const g of T.requiredGroups || []) AIR.ES_REQUIRED_GROUPS[g] = T.groups[g] || [];
    AIR.ES_AXIS_TAGS = T.groups.Axis || [];
    AIR.ES_ALL_TAGS = Object.keys(T.tags || {}).sort();
  };
  AIR.applyEsTags();
})(window.AIR);
