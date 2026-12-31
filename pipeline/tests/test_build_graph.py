import io
import json
import os
import sys
import unittest
import zipfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import build_graph  # noqa: E402


class TestBuildGraph(unittest.TestCase):
    def setUp(self):
        self.positions = build_graph.load_positions(build_graph.DEFAULT_POSITIONS)

    def test_parse_infobox_gender_does_not_bleed_next_line(self):
        # Regression test: empty |性别= followed by |生日= must return ""
        ib = "{{Infobox\n|简体中文名= 大河内一楼\n|性别=\n|生日= 1968年3月28日\n}}"
        self.assertEqual(build_graph.parse_infobox_gender(ib), "")
        self.assertEqual(build_graph.parse_infobox_cn_name(ib), "大河内一楼")

    def test_parse_infobox_handles_crlf_line_endings(self):
        ib = "{{Infobox\r\n|简体中文名= 花泽香菜\r\n|性别= 女\r\n|生日= 1989年2月25日\r\n}}"
        self.assertEqual(build_graph.parse_infobox_gender(ib), "f")
        self.assertEqual(build_graph.parse_infobox_cn_name(ib), "花泽香菜")

    def test_parse_infobox_gender_normalizes_values(self):
        self.assertEqual(build_graph.parse_infobox_gender("|性别= 女\n"), "f")
        self.assertEqual(build_graph.parse_infobox_gender("|性别= 女性\n"), "f")
        self.assertEqual(build_graph.parse_infobox_gender("|性别= 男\n"), "m")
        self.assertEqual(build_graph.parse_infobox_gender("|性别= 男性\n"), "m")
        self.assertEqual(build_graph.parse_infobox_gender("|性别= 非二元性别\n"), "")

    def test_build_from_fixture_matches_expected_structure_and_denominators(self):
        raw_zip = build_graph.make_fixture_zip()
        with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
            manifest, core, staff, chars = build_graph.build_from_zip(
                zf, "anime", self.positions, "fixture-v1", "fixture", "abc123"
            )

        self.assertEqual(manifest["subjectType"], "anime")
        self.assertEqual(manifest["subjectTypeId"], 2)
        self.assertEqual(manifest["stats"]["subjects"], 4)  # game 999001 excluded

        # CV 4765: works {8, 18635}, chars {2, 5, 3(minor)}, leads {2, 5}
        den_4765 = core["cvDen"]["4765"]
        self.assertEqual(den_4765, [2, 2, 2, 2, 2, 3, 3])
        self.assertEqual(core["cvDen"]["3818"], [2, 2, 2, 2, 2, 2, 2])
        # CV 30858: subject 18635 char 7 (rt=2), subject 328609 char 6 (rt=1) & char 3 (rt=4)
        self.assertEqual(core["cvDen"]["30858"], [2, 2, 2, 1, 2, 3, 3])

        # Person 389 had blank gender followed by |生日=, must be ""
        self.assertEqual(core["persons"]["389"][3], "")

        # Invalid position 4003 dropped from subject 8
        edges_8 = staff["staffEdges"]["8"]
        pos_list_8 = [edges_8[i + 1] for i in range(0, len(edges_8), 2)]
        self.assertNotIn(4003, pos_list_8)
        self.assertIn(67, pos_list_8)

        # Character dictionary populated
        self.assertEqual(chars["characters"]["1"], "ルルーシュ・ランペルージ")
        self.assertNotIn("99999", chars["characters"])
        # Sparse cvDub sidecar present as dict (empty for fixture with only type=0 edges)
        self.assertIsInstance(core["cvDub"], dict)
        self.assertEqual(core["cvDub"], {})

    def test_build_exports_sparse_cv_dub_types(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("subject.jsonlines", json.dumps({"id": 1, "type": 2, "name": "A", "name_cn": "A", "date": "2020-01-01", "score": 8.0}) + "\n")
            zf.writestr("subject-characters.jsonlines", json.dumps({"subject_id": 1, "character_id": 10, "type": 1}) + "\n")
            zf.writestr(
                "person-characters.jsonlines",
                "\n".join([
                    json.dumps({"subject_id": 1, "person_id": 100, "character_id": 10, "type": 0}),
                    json.dumps({"subject_id": 1, "person_id": 200, "character_id": 10, "type": 3}),
                ]) + "\n",
            )
            zf.writestr("subject-persons.jsonlines", "")
            zf.writestr(
                "person.jsonlines",
                "\n".join([
                    json.dumps({"id": 100, "type": 1, "name": "JP", "career": ["seiyu"], "infobox": ""}),
                    json.dumps({"id": 200, "type": 1, "name": "CN", "career": ["seiyu"], "infobox": ""}),
                ]) + "\n",
            )
            zf.writestr("character.jsonlines", json.dumps({"id": 10, "name": "Char"}) + "\n")

        with zipfile.ZipFile(io.BytesIO(buf.getvalue())) as zf:
            _, core, _, _ = build_graph.build_from_zip(zf, "anime", self.positions, "dub-v1", "dub", "def")

        self.assertEqual(core["cvDub"], {"1": [0, 3]})


if __name__ == "__main__":
    unittest.main()
