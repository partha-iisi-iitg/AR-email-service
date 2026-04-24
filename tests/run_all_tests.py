
import subprocess
import os
import sys

def run_tests():
    test_dir = "tests"
    test_files = [f for f in os.listdir(test_dir) if f.startswith("test_") and f.endswith(".py")]
    
    print("="*60)
    print(f"Academic Research Automation Mailer - Test Runner")
    print("="*60)
    
    passed = 0
    failed = 0
    
    for test in sorted(test_files):
        print(f"\nRunning: {test}...")
        try:
            # Run with PYTHONPATH set to current dir so imports work
            env = os.environ.copy()
            env["PYTHONPATH"] = os.getcwd()
            
            result = subprocess.run(
                [sys.executable, os.path.join(test_dir, test)],
                env=env,
                capture_output=True,
                text=True
            )
            
            if result.returncode == 0:
                print(f"✅ {test} PASSED")
                passed += 1
            else:
                print(f"❌ {test} FAILED")
                print("-" * 20 + " Error Output " + "-" * 20)
                print(result.stdout)
                print(result.stderr)
                print("-" * 54)
                failed += 1
        except Exception as e:
            print(f"💥 {test} CRASHED: {e}")
            failed += 1
            
    print("\n" + "="*60)
    print(f"SUMMARY: {passed} Passed, {failed} Failed")
    print("="*60)

if __name__ == "__main__":
    run_tests()
