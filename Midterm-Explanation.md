# Midterm requirements explanation

Hi! as you may notice, this project is bigger than what the midterm project requires. i tried to keep the exam requirements in separate files to make them easy to find.

**you can try the app via this [link](https://amirhosseinaghighi.github.io/DuckyWeather).**  
**also, the github repo is accessible via this [link](https://github.com/AmirhosseinAghighi/DuckyWeather).**

## what files to read

- `index.html`
- `style.css`
- `script.js`
- `places.js`
- `weather.js`

`index.html` and `style.css` include the project’s main layout and styles. additional things like the earth sphere are created using canvas in `map.js`, and all the styles and js code for the effects are in the `effect` directory, so you can ignore those.

also, you can ignore `geography.js` since it just includes the country and world geometry used to create the earth texture.

## what’s inside each js file

### script.js

here we defined how to handle events and user actions, like when the user types in the search box. we also load the search history and add badges for old searches here.

### places.js

here we have an interface for local storage to give us better control over what we store in it and read from it. we defined the structure for storing the search history and its results here.

### weather.js

here we defined functions to fetch data or decode the weather results so we can show the weather status for the selected location.

## How AI assisted me in this project

i defined the basic layout and wrote the landing page and search section in `index.html` by hand. for the midterm files, ai helped with the local storage structure, handled edge cases in `script.js`, and wrote the functions that decode weather codes. ai also helped adjust sizes for responsiveness and handled the accessibility features.

for the globe and visual effects, which are outside the midterm requirements, ai wrote all of `geography.js`, about 90% of `map.js`, and all the code in the `effect` directory. ai also created all the SVGs + explanation comments.

i’ve been working as a frontend developer for several years. i also reviewed the AI generated code and understand how it works and fits into the project.
