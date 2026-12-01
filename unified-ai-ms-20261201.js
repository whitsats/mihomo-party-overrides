// Clash Party 全局 JavaScript 覆写。使用时关闭旧的三个全局脚本，DNS 覆写开关保持关闭。
function main(config) {
  const rules = config.rules || [];
  const groups = config["proxy-groups"] || [];
  const match = rules.find(rule => rule.startsWith("MATCH,"));
  const matchName = match && match.split(",")[1];
  const usable = group => group.type === "select" &&
    !["GLOBAL", "DIRECT", "REJECT"].includes(group.name) &&
    (group.use?.length || group["include-all"] || group["include-all-proxies"] ||
     group["include-all-providers"] ||
     group.proxies?.some(name => !["DIRECT", "REJECT", "PASS", "COMPATIBLE"].includes(name)));
  const candidates = groups.filter(usable);
  const mainGroup = candidates.find(group => /节点选择|节点列表/.test(group.name)) ||
    candidates.find(group => group.name === matchName && !/漏网|兜底/.test(group.name)) ||
    (candidates.length === 1 ? candidates[0] : undefined);
  const proxy = mainGroup?.name;

  // 按站点或地域独立的域名维护。不要在这里写品牌关键词或整个云厂商的公用域名。
  const domesticSuffix = [
    "bigmodel.cn", "chatglm.cn", "zhipuai.cn", "siliconflow.cn", "moonshot.cn",
    "minimaxi.com", "sensenova.cn", "agnes-ai.cn", "doubao.com", "qianwen.com",
    "cn-beijing.maas.aliyuncs.com"
  ];
  const domesticHost = [
    "dashscope.aliyuncs.com", "coding.dashscope.aliyuncs.com", "ark.cn-beijing.volces.com",
    "hunyuan.tencentcloudapi.com", "hunyuan.tencent.com", "yuanbao.tencent.com",
    "spark-api.xf-yun.com", "xinghuo.xfyun.cn", "yiyan.baidu.com", "qianfan.baidubce.com"
  ];
  const foreignSuffix = [
    "z.ai", "siliconflow.com", "moonshot.ai", "minimax.io", "qwen.ai",
    "ap-southeast-1.maas.aliyuncs.com", "us-east-1.maas.aliyuncs.com",
    "eu-central-1.maas.aliyuncs.com", "ap-northeast-1.maas.aliyuncs.com",
    "cn-hongkong.maas.aliyuncs.com", "freebuff.com", "codebuff.com",
    "githubcopilot.com", "githubusercontent.com", "githubassets.com", "ghe.com", "antigravity.google",
    "goog", "run.app", "googleapis.com", "googleusercontent.com", "deepmind.com",
    "deepmind.google", "g.co", "dl.google.com", "dl.l.google.com", "tools.google.com",
    "tools.l.google.com", "cache.pack.google.com"
  ];
  const foreignHost = [
    "accounts.google.com", "default.exp-tas.com", "dashscope-intl.aliyuncs.com", "dashscope-us.aliyuncs.com",
    "coding-intl.dashscope.aliyuncs.com", "cn-hongkong.dashscope.aliyuncs.com"
  ];
  const domesticDNS = ["https://223.5.5.5/dns-query", "https://120.53.53.53/dns-query"];
  const foreignDNS = proxy
    ? ["https://8.8.8.8/dns-query#" + proxy, "https://1.1.1.1/dns-query#" + proxy]
    : domesticDNS;
  const suffixKeys = list => list.map(domain => "+." + domain);
  const policy = {};
  for (const key of [...suffixKeys(domesticSuffix), ...domesticHost]) policy[key] = domesticDNS;
  if (proxy) {
    for (const key of [...suffixKeys(foreignSuffix), ...foreignHost,
      ...suffixKeys(["google.com", "github.com", "anthropic.com", "claude.ai", "openai.com",
        "chatgpt.com", "oaistatic.com", "oaiusercontent.com"])]) policy[key] = foreignDNS;
  }
  config.dns = {
    enable: true, ipv6: false, listen: "127.0.0.1:1053",
    "enhanced-mode": "fake-ip", "fake-ip-range": "198.18.0.1/16",
    "fake-ip-filter-mode": "blacklist",
    "fake-ip-filter": [
      "*.lan", "*.local", "*.localhost", "localhost.ptlogin2.qq.com", "localhost.sec.qq.com",
      "*.msftconnecttest.com", "*.msftncsi.com", "captive.apple.com", "+.ntp.org",
      "time.windows.com", "time.apple.com", "time.*.com", "ntp.*.com", "+.stun.*.*",
      "+.stun.*.*.*", "*.router.asus.com", "*.tplinkwifi.net"
    ],
    "use-hosts": true, "use-system-hosts": false, "respect-rules": false,
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    "proxy-server-nameserver": domesticDNS, "direct-nameserver": domesticDNS,
    "direct-nameserver-follow-policy": false, nameserver: domesticDNS,
    "nameserver-policy": policy
  };
  if (proxy) {
    config.dns.fallback = foreignDNS;
    config.dns["fallback-filter"] = {geoip: true, "geoip-code": "CN",
      ipcidr: ["240.0.0.0/4", "0.0.0.0/32"],
      domain: suffixKeys(["facebook.com", "youtube.com"])};
  } else {
    console.log("未找到有代理节点的主选择组。境外服务沿用此订阅的路由，请检查代理组。");
  }

  const front = [];
  if (proxy) {
    for (const domain of foreignHost) front.push("DOMAIN," + domain + "," + proxy);
    for (const domain of foreignSuffix) front.push("DOMAIN-SUFFIX," + domain + "," + proxy);
    front.push("GEOSITE,github," + proxy, "DOMAIN-KEYWORD,antigravity," + proxy,
      "DOMAIN-WILDCARD,production-copilot-host*.webpubsub.azure.com," + proxy,
      "DOMAIN-WILDCARD,copilot-reports-*.b01.azurefd.net," + proxy,
      "DOMAIN-WILDCARD,usagereports*.blob.core.windows.net," + proxy);
  }
  for (const domain of domesticHost) front.push("DOMAIN," + domain + ",DIRECT");
  for (const domain of domesticSuffix) front.push("DOMAIN-SUFFIX," + domain + ",DIRECT");
  front.push("DOMAIN-SUFFIX,bing.com,DIRECT",
    "DOMAIN,rewards.microsoft.com,DIRECT",
    "AND,((DST-PORT,22),(IP-CIDR,35.212.225.115/32)),DIRECT");
  const newRules = new Set(front);
  config.rules = [...front, ...rules.filter(rule => !newRules.has(rule))];
  return config;
}
