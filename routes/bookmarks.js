// routes/bookmarks.js
const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const Bookmark = require('../models/Bookmark');

const router = express.Router();

// Helper function to fetch URL metadata
const fetchUrlMetadata = async (url) => {
  try {
    const response = await axios.get(url, {
      timeout: 5000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    const $ = cheerio.load(response.data);
    
    // Try to get title from various sources
    const title = $('meta[property="og:title"]').attr('content') ||
                 $('meta[name="twitter:title"]').attr('content') ||
                 $('title').text() ||
                 url;
    
    const description = $('meta[property="og:description"]').attr('content') ||
                       $('meta[name="twitter:description"]').attr('content') ||
                       $('meta[name="description"]').attr('content') ||
                       '';
    
    return {
      title: title.trim().substring(0, 200),
      description: description.trim().substring(0, 1000)
    };
  } catch (error) {
    console.error('Error fetching URL metadata:', error.message);
    return { title: url, description: '' };
  }
};

// GET /api/bookmarks - Get all bookmarks with optional search and filtering
router.get('/', async (req, res) => {
  try {
    const { q, tags, favorite } = req.query;
    const query = { user: req.user._id };

    // Text search
    if (q) {
      query.$text = { $search: q };
    }

    // Tag filtering
    if (tags) {
      const tagArray = tags.split(',').map(tag => tag.trim().toLowerCase());
      query.tags = { $in: tagArray };
    }

    // Favorite filtering
    if (favorite === 'true') {
      query.isFavorite = true;
    }

    const bookmarks = await Bookmark.find(query)
      .sort({ updatedAt: -1 })
      .select('-user');

    res.json(bookmarks);
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/bookmarks - Create a new bookmark
router.post('/', async (req, res) => {
  try {
    const { url, title, description, tags, isFavorite } = req.body;

    // Validation
    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    // URL validation
    const urlRegex = /^https?:\/\/.+/;
    if (!urlRegex.test(url)) {
      return res.status(400).json({ error: 'Please enter a valid URL' });
    }

    // Auto-fetch metadata if title is not provided
    let finalTitle = title;
    let finalDescription = description || '';

    if (!title) {
      const metadata = await fetchUrlMetadata(url);
      finalTitle = metadata.title;
      finalDescription = finalDescription || metadata.description;
    }

    if (!finalTitle) {
      return res.status(400).json({ error: 'Title is required' });
    }

    if (finalTitle.length > 200) {
      return res.status(400).json({ error: 'Title must be less than 200 characters' });
    }

    if (finalDescription.length > 1000) {
      return res.status(400).json({ error: 'Description must be less than 1000 characters' });
    }

    // Process tags
    const processedTags = tags ? tags.map(tag => tag.trim().toLowerCase()).filter(tag => tag) : [];

    const bookmark = new Bookmark({
      url,
      title: finalTitle,
      description: finalDescription,
      tags: processedTags,
      isFavorite: isFavorite || false,
      user: req.user._id
    });

    await bookmark.save();

    const bookmarkResponse = bookmark.toObject();
    delete bookmarkResponse.user;

    res.status(201).json(bookmarkResponse);
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/bookmarks/:id - Get a specific bookmark
router.get('/:id', async (req, res) => {
  try {
    const bookmark = await Bookmark.findOne({ 
      _id: req.params.id, 
      user: req.user._id 
    }).select('-user');

    if (!bookmark) {
      return res.status(404).json({ error: 'Bookmark not found' });
    }

    res.json(bookmark);
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid bookmark ID' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/bookmarks/:id - Update a bookmark
router.put('/:id', async (req, res) => {
  try {
    const { url, title, description, tags, isFavorite } = req.body;

    // Validation
    if (!url || !title) {
      return res.status(400).json({ error: 'URL and title are required' });
    }

    // URL validation
    const urlRegex = /^https?:\/\/.+/;
    if (!urlRegex.test(url)) {
      return res.status(400).json({ error: 'Please enter a valid URL' });
    }

    if (title.length > 200) {
      return res.status(400).json({ error: 'Title must be less than 200 characters' });
    }

    if (description && description.length > 1000) {
      return res.status(400).json({ error: 'Description must be less than 1000 characters' });
    }

    // Process tags
    const processedTags = tags ? tags.map(tag => tag.trim().toLowerCase()).filter(tag => tag) : [];

    const bookmark = await Bookmark.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      {
        url,
        title,
        description: description || '',
        tags: processedTags,
        isFavorite: isFavorite || false
      },
      { new: true, runValidators: true }
    ).select('-user');

    if (!bookmark) {
      return res.status(404).json({ error: 'Bookmark not found' });
    }

    res.json(bookmark);
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid bookmark ID' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/bookmarks/:id - Delete a bookmark
router.delete('/:id', async (req, res) => {
  try {
    const bookmark = await Bookmark.findOneAndDelete({ 
      _id: req.params.id, 
      user: req.user._id 
    });

    if (!bookmark) {
      return res.status(404).json({ error: 'Bookmark not found' });
    }

    res.json({ message: 'Bookmark deleted successfully' });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid bookmark ID' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/bookmarks/fetch-metadata - Fetch URL metadata
router.post('/fetch-metadata', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    const urlRegex = /^https?:\/\/.+/;
    if (!urlRegex.test(url)) {
      return res.status(400).json({ error: 'Please enter a valid URL' });
    }

    const metadata = await fetchUrlMetadata(url);
    res.json(metadata);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch metadata' });
  }
});

module.exports = router;