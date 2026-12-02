window.MODEL = {
  "source": "https://github.com/hw-native-sys/simpler/issues/1791",
  "target": {
    "platform": "a2a3",
    "device": 0,
    "run_id": null,
    "job_id": null,
    "pins": null,
    "reported_delta_percent": 4
  },
  "reference": {
    "command_device": 4,
    "metric": "median effective_us",
    "baseline": "8e00319e28cd2ea9f7f7f795a2b1e182956b91bd",
    "candidate": "e51c3aeecfaf982137b6adc67ca13749b0c95717",
    "warmup": 5,
    "rounds": 100
  },
  "rows": [
    {
      "id": "hca",
      "case": "HCA",
      "variant": "#1540",
      "baseline_us": 259.2,
      "candidate_us": 270.5
    },
    {
      "id": "swa",
      "case": "SWA",
      "variant": "#1540",
      "baseline_us": 244.0,
      "candidate_us": 253.3
    }
  ],
  "rank": {
    "logical_rank": 3,
    "status": "unverified_candidate",
    "physical_device": null,
    "world_size": null
  }
};
