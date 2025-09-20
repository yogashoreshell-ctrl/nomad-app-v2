import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
import requests

# Set the path to your downloaded chromedriver.exe file
# Make sure to update this with the correct path on your computer.
driver_path = "C:/Users/mypcs/Projects/Nomad5/chromedriver-win64/chromedriver.exe"

# Set up the Service object with the correct path
service = Service(executable_path=driver_path)

# You can keep your existing options here
chrome_options = Options()

# The list where we will store the scraped flight data
all_flights = []

try:
    print("Opening browser...")
    driver = webdriver.Chrome(service=service, options=chrome_options)

    # Use a real website URL here, with a proper prefix (https://)
    driver.get("https://www.atl.com/flight-search/")
    
    print("Page loaded. Waiting for search content...")

    # Increased timeout to 30 seconds
    search_input = WebDriverWait(driver, 30).until(
        EC.presence_of_element_located((By.ID, "query"))
    )

    search_input.clear()
    search_input.send_keys("New York")
    
    print("Entered text. Waiting for dropdown...")
    
    # Increased timeout to 30 seconds
    wait = WebDriverWait(driver, 30)
    dropdown_container = wait.until(EC.visibility_of_element_located((By.ID, "ui-id-1")))

    first_option = dropdown_container.find_element(By.CLASS_NAME, "autocomplete-item")
    first_option.click()

    print("Option selected. Finding search button...")
    
    search_button = wait.until(EC.element_to_be_clickable((By.CLASS_NAME, "search-button")))
    search_button.click()
    
    print("Search submitted successfully. Waiting for results...")
    
    # --- NEW CODE TO FIND AND EXTRACT RESULTS ---
    # Increased timeout to 30 seconds
    results_table = wait.until(
        EC.presence_of_element_located((By.ID, "flight-data-table"))
    )

    flight_rows = results_table.find_elements(By.CLASS_NAME, "arrivals-row")

    print(f"Found {len(flight_rows)} flight rows.")
    print("--- Extracted Data ---")
    
    for row in flight_rows:
        flight_data = {}
        # Find the elements with the specific classes inside each row
        airline_name = row.find_element(By.CLASS_NAME, "airline-name").text
        origin_city = row.find_element(By.CLASS_NAME, "flight-city").text
        
        all_cells = row.find_elements(By.TAG_NAME, "td")
        scheduled_time = all_cells[2].find_element(By.CLASS_NAME, "flight-td").text
        actual_time = all_cells[3].find_element(By.CLASS_NAME, "flight-td").text

        # Store the extracted data in a dictionary
        flight_data['Airline'] = airline_name.strip()
        flight_data['Origin'] = origin_city.strip()
        flight_data['Scheduled'] = scheduled_time.strip()
        flight_data['Actual/Estimated'] = actual_time.strip()

        # Add the dictionary to our list
        all_flights.append(flight_data)
        
        # Print the extracted data (optional, for debugging)
        print(f"Airline: {flight_data['Airline']}")
        print(f"Origin: {flight_data['Origin']}")
        print(f"Scheduled: {flight_data['Scheduled']}")
        print(f"Actual/Estimated: {flight_data['Actual/Estimated']}")
        print("-" * 20)
    
    print("--- End of Data ---")

    # --- NEW CODE TO SEND DATA TO FIREBASE CLOUD FUNCTION ---
    function_url = "https://us-central1-nomad5-232d6.cloudfunctions.net/processFlightIngestion"
    
    payload = {
        "data": {
            "flights": all_flights
        }
    }
    
    print("Sending data to Firebase Cloud Function...")
    
    # Use the requests library to send a POST request
    response = requests.post(function_url, json=payload)
    
    print("Data sent successfully!")
    print(f"Response from function: {response.json()}")

except Exception as e:
    print("An error occurred:", e)

finally:
    if 'driver' in locals() and driver:
        # Wait a few seconds to see the results before closing
        time.sleep(3)
        driver.quit()
        print("Browser closed.")