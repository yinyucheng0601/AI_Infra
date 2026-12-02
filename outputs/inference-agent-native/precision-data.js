window.precisionCase = {
  "model": "DeepSeek V4.1 Flash",
  "case": "decode_layer",
  "atol": 0.01,
  "rtol": 0.0078125,
  "reported_run": {
    "job": "126375932416",
    "source": "https://github.com/hw-native-sys/pypto-lib/issues/1680",
    "checks": [
      {
        "id": "attention_output",
        "mismatches": 8282,
        "elements": 368640,
        "old_budget": 0.02,
        "merged_budget": 0.025,
        "rank": 1,
        "active_rows": [
          0,
          72
        ]
      },
      {
        "id": "attention_hidden",
        "mismatches": 25039,
        "elements": 1474560,
        "old_budget": 0.015,
        "merged_budget": 0.02,
        "rank": 1,
        "active_rows": [
          0,
          72
        ]
      }
    ]
  },
  "historical_head": "974ae4087a849dfe97503a8389a815027f5eedda",
  "merged_head": "dee3858fdbdd374ca69fa879dd5feeaaeccc522b",
  "merge_revision": "d02a6bb9b615107cfa42cf7f1d5755dedb091792",
  "merged_source": "https://github.com/hw-native-sys/pypto-lib/pull/1678",
  "qualification": "unverified"
};
