const builtinLists = [
  ['nature', '户外与自然', '基础', 'tree 树\nriver 河流\nflower 花\ncloud 云\nstone 石头\nleaf 叶子\nsun 太阳\nrain 雨\nmountain 山\ngarden 花园\nstorm 暴风雨\nforest 森林'],
  ['travel', '出门去旅行', '基础', 'bus 公共汽车\ntrain 火车\nmap 地图\nticket 车票\nstation 车站\nplane 飞机\nboat 小船\nbike 自行车\nbridge 桥\nroad 道路\nhotel 旅馆\nairport 机场'],
  ['home', '家里的物品', '基础', 'lamp 台灯\ndoor 门\nwindow 窗户\nsofa 沙发\nbed 床\nclock 时钟\nmirror 镜子\ntowel 毛巾\nbasket 篮子\npillow 枕头\nblanket 毯子\nshelf 架子'],
  ['actions', '动起来', '基础', 'jump 跳跃\nwalk 步行\nrun 跑步\nswim 游泳\nclimb 攀爬\ndraw 画画\nwrite 写字\nsing 唱歌\ndance 跳舞\nread 阅读\nlisten 听\nopen 打开'],
  ['food', '餐桌上的食物', '基础', 'soup 汤\nbread 面包\nrice 米饭\ntomato 西红柿\npotato 土豆\ncheese 奶酪\nlemon 柠檬\ncarrot 胡萝卜\nbeef 牛肉\nnoodles 面条\npepper 胡椒\nyogurt 酸奶'],
  ['feelings', '情绪与感受', '进阶', 'curious 好奇的\nanxious 焦虑的\nrelaxed 放松的\nproud 自豪的\nlonely 孤独的\nbored 无聊的\namazed 惊奇的\ngracious 亲切的\nconfident 自信的\npatient 有耐心的\nembarrassed 尴尬的\nhopeful 充满希望的'],
  ['phrases', '常用动词词组', '进阶', 'take notes 记笔记\nfind out 查明\nturn down 调低\ncarry on 继续\nget along 相处融洽\ngrow up 长大\nrun out of 用完\nwork out 锻炼身体\nput away 收好\nlook forward to 期待\nset up 建立\ncheck in 办理入住'],
  ['science', '天气与地理', '进阶', 'climate 气候\nhumidity 湿度\nforecast 天气预报\nglacier 冰川\nvalley 山谷\ncoast 海岸\ndrought 干旱\nearthquake 地震\nvolcano 火山\natmosphere 大气层\nisland 岛屿\ncontinent 大陆']
].map(([id, name, grade, text]) => ({ id, name, grade, words: Relay.parseWords(text) }));
